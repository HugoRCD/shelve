import { describe, test, expect } from 'vitest'
import { calculateStats, STATS_CACHE_KEY, STATS_CACHE_REVALIDATE_AFTER } from '../../server/utils/stats'

describe('calculateStats', () => {
  test('labels each total', () => {
    const stats = calculateStats({ users: 3, variables: 2, teams: 1, projects: 4, push: 30, pull: 20 })

    expect(stats.users).toEqual({ label: 'users', value: 3 })
    expect(stats.variables).toEqual({ label: 'variables', value: 2 })
    expect(stats.teams).toEqual({ label: 'teams', value: 1 })
    expect(stats.projects).toEqual({ label: 'projects', value: 4 })
    expect(stats.push).toEqual({ label: 'push', value: 30 })
    expect(stats.pull).toEqual({ label: 'pull', value: 20 })
  })

  test('calculates saved time correctly', () => {
    const stats = calculateStats({ users: 0, variables: 0, teams: 0, projects: 0, push: 100, pull: 200 })

    const totalActions = 300
    const timeSaved = totalActions * (300 - 4)

    expect(stats.savedTime.seconds).toBe(timeSaved)
    expect(stats.savedTime.minutes).toBe(Math.floor(timeSaved / 60))
    expect(stats.savedTime.hours).toBe(Math.floor(timeSaved / 3600))
  })

  test('handles empty data', () => {
    const stats = calculateStats({ users: 0, variables: 0, teams: 0, projects: 0, push: 0, pull: 0 })

    expect(stats.users.value).toBe(0)
    expect(stats.variables.value).toBe(0)
    expect(stats.teams.value).toBe(0)
    expect(stats.projects.value).toBe(0)
    expect(stats.push.value).toBe(0)
    expect(stats.pull.value).toBe(0)
    expect(stats.savedTime.seconds).toBe(0)
    expect(stats.savedTime.minutes).toBe(0)
    expect(stats.savedTime.hours).toBe(0)
  })

  test('handles a single push', () => {
    const stats = calculateStats({ users: 1, variables: 1, teams: 1, projects: 1, push: 1, pull: 0 })

    expect(stats.push.value).toBe(1)
    expect(stats.pull.value).toBe(0)
    expect(stats.savedTime.seconds).toBe(296)
  })
})

describe('stats constants', () => {
  test('cache key is defined', () => {
    expect(STATS_CACHE_KEY).toBe('nitro:functions:stats:latest.json')
  })

  test('revalidate interval is 5 minutes', () => {
    expect(STATS_CACHE_REVALIDATE_AFTER).toBe(300_000)
  })
})
