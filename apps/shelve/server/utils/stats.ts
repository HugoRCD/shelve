import type { Stats } from '@types'
import { sql } from 'drizzle-orm'
import { projects, teams, teamStats, users, variables } from '../db/schema'

export const STATS_CACHE_KEY = 'nitro:functions:stats:latest.json'
export const STATS_CACHE_REVALIDATE_AFTER = 1000 * 60 * 5 // 5 minutes

export const calculateStats = (totals: {
  users: number
  variables: number
  teams: number
  projects: number
  push: number
  pull: number
}): Stats => {
  const totalActions = totals.push + totals.pull

  const MANUAL_PROCESS_TIME = 300
  const SHELVE_PROCESS_TIME = 4
  const TIME_SAVED_PER_ACTION = MANUAL_PROCESS_TIME - SHELVE_PROCESS_TIME
  const timeSavedInSeconds = totalActions * TIME_SAVED_PER_ACTION

  return {
    users: { label: 'users', value: totals.users },
    variables: { label: 'variables', value: totals.variables },
    teams: { label: 'teams', value: totals.teams },
    projects: { label: 'projects', value: totals.projects },
    push: { label: 'push', value: totals.push },
    pull: { label: 'pull', value: totals.pull },
    savedTime: {
      seconds: timeSavedInSeconds,
      minutes: Math.floor(timeSavedInSeconds / 60),
      hours: Math.floor(timeSavedInSeconds / 3600)
    }
  }
}

export const getStats = async (): Promise<Stats> => {
  // One query on one connection: the database counts the rows and sums the actions, so none are loaded.
  // An aggregate without GROUP BY returns one row even when `team_stats` is empty.
  const [totals] = await db.select({
    users: db.$count(users),
    variables: db.$count(variables),
    teams: db.$count(teams),
    projects: db.$count(projects),
    push: sql<number>`coalesce(sum(${teamStats.pushCount}), 0)`.mapWith(Number),
    pull: sql<number>`coalesce(sum(${teamStats.pullCount}), 0)`.mapWith(Number),
  }).from(teamStats)

  return calculateStats(totals!)
}
