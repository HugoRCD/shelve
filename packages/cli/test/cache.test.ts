import { mkdtempSync, readFileSync, writeFileSync, rmSync, utimesSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CacheKeyInput } from '../src/services/cache'

type CacheModule = typeof import('../src/services/cache')

// `src/services/cache.ts` captures `homedir()` and `CACHE_DIR` at module load
// time. We therefore need to mutate HOME and then dynamically import the
// module so the cache lands under the test sandbox instead of the real user
// home directory.
describe('CacheService', () => {
  const originalHome = process.env.HOME
  const originalUserProfile = process.env.USERPROFILE
  let sandbox: string
  let cache: CacheModule

  const input: CacheKeyInput = {
    url: 'https://shelve.cloud',
    teamSlug: 'acme',
    projectName: 'web',
    environmentName: 'production',
  }
  const token = 'she_live_'.concat('a'.repeat(40))
  const variables = [
    { key: 'DATABASE_URL', value: 'postgres://prod' },
    { key: 'API_KEY', value: 'sk-abc' },
  ]

  beforeEach(async () => {
    sandbox = mkdtempSync(join(tmpdir(), 'shelve-cache-'))
    process.env.HOME = sandbox
    process.env.USERPROFILE = sandbox
    vi.resetModules()
    cache = await import('../src/services/cache')
  })

  afterEach(() => {
    rmSync(sandbox, { recursive: true, force: true })
    process.env.HOME = originalHome
    process.env.USERPROFILE = originalUserProfile
  })

  it('writes and reads back variables with the same token', () => {
    cache.CacheService.write(input, token, variables)
    const read = cache.CacheService.read(input, token, 60_000)
    expect(read).toEqual(variables)
  })

  it('returns null when the file does not exist', () => {
    expect(cache.CacheService.read(input, token, 60_000)).toBeNull()
  })

  it('refuses to write without a token', () => {
    cache.CacheService.write(input, '', variables)
    expect(cache.CacheService.read(input, token, 60_000)).toBeNull()
  })

  it('returns null when reading without a token', () => {
    cache.CacheService.write(input, token, variables)
    expect(cache.CacheService.read(input, '', 60_000)).toBeNull()
  })

  it('fails decryption (returns null) when the token changes', () => {
    cache.CacheService.write(input, token, variables)
    const tampered = cache.CacheService.read(input, 'she_live_'.concat('b'.repeat(40)), 60_000)
    expect(tampered).toBeNull()
  })

  it('respects TTL: stale entries are not returned', () => {
    cache.CacheService.write(input, token, variables)
    const file = cache.cacheFilePath(input, token)
    const past = (Date.now() - 60 * 60 * 1000) / 1000
    utimesSync(file, past, past)
    expect(cache.CacheService.read(input, token, 60_000)).toBeNull()
  })

  it('returns the payload when ttlMs is 0 (no expiry)', () => {
    cache.CacheService.write(input, token, variables)
    const file = cache.cacheFilePath(input, token)
    const past = (Date.now() - 365 * 24 * 60 * 60 * 1000) / 1000
    utimesSync(file, past, past)
    const read = cache.CacheService.read(input, token, 0)
    expect(read).toEqual(variables)
  })

  it('returns null when the ciphertext is tampered with', () => {
    cache.CacheService.write(input, token, variables)
    const file = cache.cacheFilePath(input, token)
    expect(existsSync(file)).toBe(true)
    const blob = readFileSync(file)
    blob[blob.length - 1] = (blob[blob.length - 1] ?? 0) ^ 0xff
    writeFileSync(file, blob)
    expect(cache.CacheService.read(input, token, 60_000)).toBeNull()
  })

  it('produces different cache keys for different envs', () => {
    const a = cache.cacheFilePath(input, token)
    const b = cache.cacheFilePath({ ...input, environmentName: 'staging' }, token)
    expect(a).not.toBe(b)
  })

  it('ignores trailing slashes in the base URL for the cache key', () => {
    const a = cache.cacheFilePath(input, token)
    const b = cache.cacheFilePath({ ...input, url: 'https://shelve.cloud/' }, token)
    expect(a).toBe(b)
  })

  it('deletes files neither written nor read for 30 days on the next write', () => {
    const daysAgo = (days: number): number => (Date.now() - days * 24 * 60 * 60 * 1000) / 1000
    const fileOf = (environmentName: string, read: number, written: number): string => {
      cache.CacheService.write({ ...input, environmentName }, token, variables)
      const file = cache.cacheFilePath({ ...input, environmentName }, token)
      utimesSync(file, daysAgo(read), daysAgo(written))
      return file
    }
    const unused = fileOf('unused', 31, 31)
    const recent = fileOf('recent', 29, 29)
    const usedOffline = fileOf('offline', 31, 31)
    expect(cache.CacheService.read({ ...input, environmentName: 'offline' }, token, 0)).toEqual(variables)

    cache.CacheService.write(input, token, variables)
    expect([unused, recent, usedOffline].map(file => existsSync(file))).toEqual([false, true, true])
    // Reading a file keeps it on disk, but doesn't make its secrets any fresher.
    expect(cache.CacheService.read({ ...input, environmentName: 'offline' }, token, 60_000)).toBeNull()
  })

  it('only cleans up the files it created', () => {
    cache.CacheService.write(input, token, variables)
    const file = cache.cacheFilePath(input, token)
    const interrupted = `${file}.123.tmp`
    const foreign = ['notes.txt', 'backup.cache'].map(name => join(dirname(file), name))
    const longAgo = (Date.now() - 31 * 24 * 60 * 60 * 1000) / 1000
    for (const path of [interrupted, ...foreign]) {
      writeFileSync(path, 'content')
      utimesSync(path, longAgo, longAgo)
    }

    cache.CacheService.write(input, token, variables)
    expect(existsSync(interrupted)).toBe(false)
    expect(foreign.map(path => existsSync(path))).toEqual([true, true])
  })
})
