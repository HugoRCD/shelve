import { TeamRole } from '@types'

/** The environments an admin still has to check: production isn't marked, and personal secrets apply there. */
export default defineEventHandler(async (event): Promise<string[]> => {
  const { team } = await requireUserTeam(event, await getTeamSlugFromEvent(event), { minRole: TeamRole.ADMIN })
  return new EnvironmentsService().getUnreviewedEnvironments(team.id)
})
