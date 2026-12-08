import { TeamRole } from '@types'

export default eventHandler(async (event) => {
  const slug = await getTeamSlugFromEvent(event)
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.OWNER })

  await new TeamsService().deleteTeam({ teamId: team.id, slug: team.slug })
  // Kept with the team's other entries until they expire, for anyone investigating the deletion.
  await logAudit(event, {
    teamId: team.id,
    action: 'team.delete',
    resourceType: 'team',
    resourceId: team.id,
    metadata: { name: team.name, slug: team.slug },
  })

  return {
    statusCode: 200,
    message: 'Team deleted',
  }
})
