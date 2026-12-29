import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync, statSync, chmodSync, existsSync, utimesSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { EnvVarExport } from '@types'
import { isDebug, debugLog } from '../constants'
import { cliWarn } from '../utils/output'
import { isRecoverableHttpError } from './api-error'

const CACHE_DIR = join(homedir(), '.shelve', 'cache')
const CACHE_VERSION = 1
const CACHE_INFO = Buffer.from('shelve-cache-v1')
const KEY_LENGTH = 32
const IV_LENGTH = 12
const TAG_LENGTH = 16
const UNUSED_MS = 30 * 24 * 60 * 60 * 1000
/** The files this CLI creates, including the temporary one of an interrupted write. */
const CACHE_FILE_NAME = /^[0-9a-f]{64}\.cache(\.\d+\.tmp)?$/
/** Files already reported as impossible to delete: `--watch` gets the same refusal on every poll. */
const reportedFiles = new Set<string>()

type CachePayload = {
  v: number
  /** When the secrets were fetched. The cache expires by it, not by the date of the file. */
  ts: number
  variables: EnvVarExport[]
}

export type CacheKeyInput = {
  url: string
  teamSlug: string
  projectName: string
  environmentName: string
}

function ensureCacheDir(): void {
  if (!existsSync(CACHE_DIR)) {
    mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 })
  }
}

function chmod600(path: string): void {
  if (process.platform === 'win32') return
  try {
    chmodSync(path, 0o600)
  } catch (err) {
    if (isDebug()) debugLog(`Failed to chmod 600 ${path}`, err)
  }
}

function cacheFile({ url, teamSlug, projectName, environmentName }: CacheKeyInput, ...rest: string[]): string {
  const id = createHash('sha256')
    .update([url.replace(/\/+$/, ''), teamSlug, projectName, environmentName, ...rest].join('|'))
    .digest('hex')
  return join(CACHE_DIR, `${id}.cache`)
}

/** Each key has its own file, so refusing one key leaves the cache of the others alone. */
export function cacheFilePath(input: CacheKeyInput, token: string): string {
  return cacheFile(input, token)
}

/** The file every key shared up to 5.3.1. Nothing reads it anymore, so it only leaves secrets on disk. */
function sharedCacheFilePath(input: CacheKeyInput): string {
  return cacheFile(input)
}

/** Deletes the files the CLI hasn't used lately, such as those of a key that was replaced. */
function removeUnusedFiles(): void {
  for (const name of readdirSync(CACHE_DIR)) {
    if (!CACHE_FILE_NAME.test(name)) continue
    const file = join(CACHE_DIR, name)
    try {
      if (Date.now() - statSync(file).mtimeMs > UNUSED_MS) rmSync(file, { force: true })
    } catch (err) {
      debugLog(`Failed to delete unused cache ${file}`, err)
    }
  }
}

/** Sets the write date, because a backup or a virus scan changes the read date too. */
function markAsUsed(file: string): void {
  try {
    const now = new Date()
    utimesSync(file, now, now)
  } catch (err) {
    debugLog(`Failed to mark cache as used ${file}`, err)
  }
}

function deriveKey(token: string, salt: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', Buffer.from(token), salt, CACHE_INFO, KEY_LENGTH))
}

export class CacheService {

  static write(input: CacheKeyInput, token: string, variables: EnvVarExport[]): void {
    if (!token) return
    try {
      ensureCacheDir()
      const file = cacheFilePath(input, token)
      const salt = randomBytes(16)
      const key = deriveKey(token, salt)
      const iv = randomBytes(IV_LENGTH)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      const payload: CachePayload = { v: CACHE_VERSION, ts: Date.now(), variables }
      const plaintext = Buffer.from(JSON.stringify(payload), 'utf-8')
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
      const tag = cipher.getAuthTag()
      const blob = Buffer.concat([
        Buffer.from([CACHE_VERSION]),
        salt,
        iv,
        tag,
        ciphertext,
      ])
      const tmp = `${file}.${process.pid}.tmp`
      writeFileSync(tmp, blob, { mode: 0o600 })
      renameSync(tmp, file)
      chmod600(file)
      CacheService.removeShared(input)
      removeUnusedFiles()
    } catch (err) {
      if (isDebug()) debugLog('Failed to write cache', err)
    }
  }

  /** Deletes the file of older versions, which also wrote it with `--no-cache`. */
  static removeShared(input: CacheKeyInput): void {
    try {
      rmSync(sharedCacheFilePath(input), { force: true })
    } catch (err) {
      debugLog('Failed to delete shared cache', err)
    }
  }

  /** @param ttlMs - How old the secrets may be, or `Infinity` to accept any date */
  static read(input: CacheKeyInput, token: string, ttlMs: number): EnvVarExport[] | null {
    if (!token) return null
    const file = cacheFilePath(input, token)
    if (!existsSync(file)) return null

    try {
      const blob = readFileSync(file)
      if (blob.length < 1 + 16 + IV_LENGTH + TAG_LENGTH) return null
      if (blob[0] !== CACHE_VERSION) return null

      const salt = blob.subarray(1, 17)
      const iv = blob.subarray(17, 17 + IV_LENGTH)
      const tag = blob.subarray(17 + IV_LENGTH, 17 + IV_LENGTH + TAG_LENGTH)
      const ciphertext = blob.subarray(17 + IV_LENGTH + TAG_LENGTH)

      const key = deriveKey(token, salt)
      const decipher = createDecipheriv('aes-256-gcm', key, iv)
      decipher.setAuthTag(tag)
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
      const payload = JSON.parse(plaintext.toString('utf-8')) as CachePayload
      if (payload.v !== CACHE_VERSION) return null
      const age = Date.now() - payload.ts
      // A date in the future comes from a clock that was ahead, so the real age is unknown.
      if (ttlMs !== Infinity && (age < 0 || age >= ttlMs)) return null
      markAsUsed(file)
      return payload.variables
    } catch (err) {
      if (isDebug()) debugLog('Cache read failed (will refetch)', err)
      return null
    }
  }

  /**
   * Deletes the cache of a key Shelve refused, such as a revoked one: it only stands in for a server that can't answer.
   *
   * @param err - What the request for these variables failed with
   * @returns Whether Shelve refused the key
   */
  static removeIfRefused(input: CacheKeyInput, token: string | undefined, err: unknown): boolean {
    const refused = isRecoverableHttpError(err, [401, 403])
    if (!refused) return false

    for (const file of token ? [cacheFilePath(input, token), sharedCacheFilePath(input)] : []) {
      try {
        rmSync(file, { force: true })
      } catch (error) {
        debugLog('Failed to delete cache', error)
        // Something else sits where the cache folder would be, so there is no cache.
        if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') continue
        if (reportedFiles.has(file)) continue
        reportedFiles.add(file)
        cliWarn(`Shelve refused the API key, but its offline cache could not be deleted. Delete it yourself: ${file}`, { evenIfQuiet: true })
      }
    }
    return true
  }

}
