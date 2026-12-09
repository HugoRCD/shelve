import { eq, lt, sql } from 'drizzle-orm'
import { rateLimits } from '../db/schema'

export type RateLimit = { max: number, windowMs: number }

const PRUNE_INTERVAL_MS = 60 * 60 * 1000
/** Longer than any window, so pruning never drops a counter that is still running. */
const PRUNE_AFTER_MS = 24 * 60 * 60 * 1000
let nextPruneAt = 0

/**
 * Takes one request from `key`'s budget of `max` per window, or refuses with a 429 once it's spent.
 * The counter is a Postgres row, so every server instance shares it, and checking and counting are
 * one statement, so parallel requests can't both take the last one.
 */
export async function enforceRateLimit(key: string, { max, windowMs }: RateLimit, message: string): Promise<void> {
  const now = new Date()
  // Dates go through the column's encoder: the postgres-js driver can't send a bare Date.
  const expired = lt(rateLimits.windowStart, new Date(now.getTime() - windowMs))
  const taken = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then ${sql.param(now, rateLimits.windowStart)} else ${rateLimits.windowStart} end`,
      },
      setWhere: sql`${expired} or ${rateLimits.count} < ${max}`,
    })
    .returning({ key: rateLimits.key })
  await pruneStaleRateLimits(now)
  if (taken.length) return

  const [current] = await db.select({ windowStart: rateLimits.windowStart }).from(rateLimits).where(eq(rateLimits.key, key))
  const retryAfterMs = (current?.windowStart.getTime() ?? now.getTime()) + windowMs - now.getTime()
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60000))
  throw createError({ statusCode: 429, statusMessage: `${message} Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` })
}

/** Deletes counters whose window ended long ago, at most once an hour per server instance. */
async function pruneStaleRateLimits(now: Date): Promise<void> {
  if (now.getTime() < nextPruneAt) return
  nextPruneAt = now.getTime() + PRUNE_INTERVAL_MS
  try {
    await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(now.getTime() - PRUNE_AFTER_MS)))
  } catch (err) {
    console.error('[rate-limit] failed to prune stale counters', { err })
  }
}
