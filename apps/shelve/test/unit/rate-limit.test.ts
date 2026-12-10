import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import * as schema from '../../server/db/schema'

const client = new PGlite()
const migrationsDir = join(__dirname, '../../server/db/migrations/postgresql')
for (const file of readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()) {
  for (const statement of readFileSync(join(migrationsDir, file), 'utf-8').split('--> statement-breakpoint')) {
    if (statement.trim()) await client.exec(statement)
  }
}
const db = drizzle(client, { schema })
vi.stubGlobal('db', db)
vi.stubGlobal('createError', (opts: { statusCode: number; statusMessage: string }) =>
  Object.assign(new Error(opts.statusMessage), opts))

const { enforceRateLimit } = await import('../../server/utils/rate-limit')

const hourly = { max: 3, windowMs: 60 * 60 * 1000 }
const take = (key: string, limit = hourly) => enforceRateLimit(key, limit, 'Too many requests.')
const allowedCount = async (key: string, times: number) =>
  (await Promise.allSettled(Array.from({ length: times }, () => take(key)))).filter(r => r.status === 'fulfilled').length

describe('enforceRateLimit', () => {
  beforeEach(async () => {
    await db.delete(schema.rateLimits)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('allows max requests per key, then refuses with a 429 and the wait', async () => {
    for (let i = 0; i < 3; i++) await expect(take('invitation:user:1')).resolves.toBeUndefined()
    await expect(take('invitation:user:1')).rejects.toMatchObject({ statusCode: 429, statusMessage: 'Too many requests. Try again in 60 minutes.' })
    await expect(take('invitation:user:2')).resolves.toBeUndefined()
  })

  test('parallel requests cannot take more than max', async () => {
    expect(await allowedCount('device-start:ip:203.0.113.7', 10)).toBe(3)
  })

  test('starts a new window once the previous one has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'))
    expect(await allowedCount('later', 4)).toBe(3)
    vi.setSystemTime(new Date('2026-01-01T10:59:30Z'))
    await expect(take('later')).rejects.toMatchObject({ statusMessage: 'Too many requests. Try again in 1 minute.' })
    vi.setSystemTime(new Date('2026-01-01T11:00:01Z'))
    expect(await allowedCount('later', 4)).toBe(3)
  })

  test('deletes counters whose window ended over a day ago', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2030-01-03T12:00:00Z'))
    await db.insert(schema.rateLimits).values([
      { key: 'stale', count: 3, windowStart: new Date('2030-01-02T11:00:00Z') },
      { key: 'recent', count: 3, windowStart: new Date('2030-01-02T13:00:00Z') },
    ])

    await take('trigger')

    const keys = (await db.select({ key: schema.rateLimits.key }).from(schema.rateLimits)).map(row => row.key).sort()
    expect(keys).toEqual(['recent', 'trigger'])
  })
})
