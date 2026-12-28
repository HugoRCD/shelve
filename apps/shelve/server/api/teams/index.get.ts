import { z } from 'zod'

export default eventHandler(async (event) => {
  const { user } = await requireAuth(event)
  const { slug } = await getValidatedQuery(event, z.object({
    slug: z.string().optional()
  }).parse)
  if (slug) {
    const { team } = await requireUserTeam(event, slug, { teamWide: false })
    return hideTeammates(event, team)
  }
  const teams = await new TeamsService().getTeams(user.id)
  const teamIds = await getApiKeyScopeIds(event, 'teamIds')
  const visible = teamIds ? teams.filter(team => teamIds.includes(team.id)) : teams
  return Promise.all(visible.map(team => hideTeammates(event, team)))
})
