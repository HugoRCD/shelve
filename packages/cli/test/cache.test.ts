import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, statSync, utimesSync, existsSync } from 'node:fs'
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
  const DAY = 24 * 60 * 60 * 1000
  /** Runs `action` as if it were some days ago, and leaves the clock at the present. */
  const daysAgo = (days: number, action: () => void): void => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - days * DAY })
    action()
    vi.useRealTimers()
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
    vi.useRealTimers()
    vi.restoreAllMocks()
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
    daysAgo(1, () => cache.CacheService.write(input, token, variables))
    expect(cache.CacheService.read(input, token, DAY / 2)).toBeNull()
    expect(cache.CacheService.read(input, token, DAY * 2)).toEqual(variables)
  })

  it('goes by the date of the secrets, not of the file', () => {
    cache.CacheService.write(input, token, variables)
    const past = (Date.now() - 10 * DAY) / 1000
    utimesSync(cache.cacheFilePath(input, token), past, past)
    expect(cache.CacheService.read(input, token, 60_000)).toEqual(variables)
  })

  it.each([365, -20])('returns a payload written %i days ago without a limit', (days) => {
    daysAgo(days, () => cache.CacheService.write(input, token, variables))
    expect(cache.CacheService.read(input, token, Infinity)).toEqual(variables)
  })

  it('accepts nothing when ttlMs is 0', () => {
    cache.CacheService.write(input, token, variables)
    expect(cache.CacheService.read(input, token, 0)).toBeNull()
  })

  it('refuses secrets dated in the future, written while the clock was ahead', () => {
    daysAgo(-20, () => cache.CacheService.write(input, token, variables))
    expect(cache.CacheService.read(input, token, DAY)).toBeNull()
  })

  it('does not count a refused read as use', () => {
    daysAgo(31, () => cache.CacheService.write(input, token, variables))
    const file = cache.cacheFilePath(input, token)
    const written = new Date(Date.now() - 31 * DAY)
    utimesSync(file, written, written)
    expect(cache.CacheService.read(input, token, DAY)).toBeNull()
    expect(statSync(file).mtime).toEqual(written)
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

  it('deletes files Shelve has not used for 30 days on the next write', () => {
    const fileOf = (environmentName: string, days: number): string => {
      daysAgo(days, () => cache.CacheService.write({ ...input, environmentName }, token, variables))
      const file = cache.cacheFilePath({ ...input, environmentName }, token)
      // Read just now, as a backup would do.
      utimesSync(file, new Date(), new Date(Date.now() - days * DAY))
      return file
    }
    const unused = fileOf('unused', 31)
    const recent = fileOf('recent', 29)
    const usedOffline = fileOf('offline', 31)
    expect(cache.CacheService.read({ ...input, environmentName: 'offline' }, token, Infinity)).toEqual(variables)

    cache.CacheService.write(input, token, variables)
    expect([unused, recent, usedOffline].map(file => existsSync(file))).toEqual([false, true, true])
    // Using a file keeps it on disk, but doesn't make its secrets any fresher.
    expect(cache.CacheService.read({ ...input, environmentName: 'offline' }, token, DAY)).toBeNull()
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

  it('reports a refused key whose file cannot be deleted once, even with --quiet', async () => {
    const { initCliContextFromArgv } = await import('../src/utils/cli-context')
    initCliContextFromArgv(['node', 'shelve', '--quiet', 'run'])
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {})
    const file = cache.cacheFilePath(input, token)
    // A directory in its place can't be deleted as a file, even by root.
    mkdirSync(file, { recursive: true })

    const refusal = Object.assign(new Error('refused'), { status: 401 })
    expect(cache.CacheService.removeIfRefused(input, token, refusal)).toBe(true)
    expect(cache.CacheService.removeIfRefused(input, token, refusal)).toBe(true)
    expect(stderr.mock.calls).toEqual([[expect.stringContaining(file)]])

    const other = cache.cacheFilePath(input, 'she_other')
    mkdirSync(other)
    cache.CacheService.removeIfRefused(input, 'she_other', refusal)
    expect(stderr.mock.calls.slice(1)).toEqual([[expect.stringContaining(other)]])
  })

  it('reports nothing when a file sits where the cache folder would be', async () => {
    const { initCliContextFromArgv } = await import('../src/utils/cli-context')
    initCliContextFromArgv(['node', 'shelve', '--quiet', 'run'])
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {})
    // Older versions kept the credentials in ~/.shelve.
    writeFileSync(join(sandbox, '.shelve'), 'token=old')

    expect(cache.CacheService.removeIfRefused(input, token, Object.assign(new Error('refused'), { status: 401 }))).toBe(true)
    expect(stderr).not.toHaveBeenCalled()
  })
})
