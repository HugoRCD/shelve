import type { TeamSecret } from '@types'

/** The secrets the team shares between its projects, without their values. */
export default defineEventHandler(async (event): Promise<TeamSecret[]> => {
  const { team } = await requireUserTeam(event, await getTeamSlugFromEvent(event))
  return listTeamSecrets(team.id)
})
