import { TeamRole } from '@types'

/** Confirms that the team's unmarked environments aren't production, so its admins aren't warned again. */
export default defineEventHandler(async (event): Promise<{ confirmed: string[] }> => {
  const { team } = await requireUserTeam(event, await getTeamSlugFromEvent(event), { minRole: TeamRole.ADMIN })
  const environments = await new EnvironmentsService().getUnreviewedEnvironments(team.id)
  // Nothing to confirm yet: a later personal secret must still bring the warning up.
  if (!environments.length) return { confirmed: [] }

  await db.update(schema.teams).set({ productionReviewedAt: new Date() }).where(eq(schema.teams.id, team.id))
  await logAudit(event, { teamId: team.id, action: 'environment.review', resourceType: 'team', resourceId: team.id, metadata: { environments } })
  return { confirmed: environments }
})
