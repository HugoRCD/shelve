import type { Stats } from '@types'

type CachedStats = {
  data: Stats
  timestamp: number
}

/**
 * Stats older than 5 minutes are refreshed before responding. A refresh left running after the response
 * never finishes on Vercel, which pauses the function once it has responded.
 */
export default defineEventHandler(async () => {
  const storage = useStorage('cache')

  const cached = await storage.getItem<CachedStats>(STATS_CACHE_KEY)

  if (cached && Date.now() - cached.timestamp <= STATS_CACHE_REVALIDATE_AFTER) {
    return cached.data
  }

  try {
    const freshStats = await getStats()
    await storage.setItem(STATS_CACHE_KEY, {
      data: freshStats,
      timestamp: Date.now()
    })
    return freshStats
  } catch (error) {
    // Older numbers are better than an error on the landing page.
    if (!cached) throw error
    console.error('Stats refresh failed, serving cached stats:', error)
    return cached.data
  }
})
