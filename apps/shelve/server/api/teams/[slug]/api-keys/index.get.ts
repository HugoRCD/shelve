import type { TeamApiKey } from '@types'
import { isNull } from 'drizzle-orm'
import { TeamRole } from '@types'

/** Whether a scope list leaves the key on the team: unrestricted, or naming at least one of the team's ids. */
function reaches(scopeIds: number[] | undefined, teamIds: number[]): boolean {
  return !scopeIds?.length || scopeIds.some(id => teamIds.includes(id))
}

/** The unexpired API keys of the team's members that reach the team. */
export default defineEventHandler(async (event): Promise<TeamApiKey[]> => {
  const slug = await getTeamSlugFromEvent(event)
  // Admins already see keys being created and used in the audit log. Only owners revoke them.
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })

  const [members, projects, environments] = await Promise.all([
    db.query.members.findMany({ where: eq(schema.members.teamId, team.id), columns: { userId: true } }),
    db.query.projects.findMany({ where: eq(schema.projects.teamId, team.id), columns: { id: true } }),
    db.query.environments.findMany({ where: eq(schema.environments.teamId, team.id), columns: { id: true } }),
  ])
  const projectIds = projects.map(project => project.id)
  const environmentIds = environments.map(environment => environment.id)

  const now = new Date()
  const apiKeys = await db.query.apiKeys.findMany({
    // Keys issued to trusted agents are managed from the team's Agents tab.
    where: and(inArray(schema.apiKeys.referenceId, members.map(member => member.userId)), isNull(schema.apiKeys.trustedAgentId)),
    orderBy: (apiKeys, { desc }) => [desc(apiKeys.createdAt)],
    columns: { id: true, name: true, start: true, scopes: true, allowedCidrs: true, expiresAt: true, lastRequest: true, createdAt: true },
    with: { user: { columns: { id: true, username: true, email: true, avatar: true } } },
  })

  // The same rule as `resolveApiKeyTeamIds`, against this team only. Scopes then only name this team's projects
  // and environments, so a member's other teams stay private.
  return apiKeys
    .filter(({ scopes, expiresAt }) => (!expiresAt || expiresAt > now)
      && reaches(scopes.teamIds, [team.id])
      && reaches(scopes.projectIds, projectIds)
      && reaches(scopes.environmentIds, environmentIds))
    .map(apiKey => ({
      ...apiKey,
      scopes: {
        permissions: apiKey.scopes.permissions,
        teamIds: apiKey.scopes.teamIds?.filter(id => id === team.id),
        projectIds: apiKey.scopes.projectIds?.filter(id => projectIds.includes(id)),
        environmentIds: apiKey.scopes.environmentIds?.filter(id => environmentIds.includes(id)),
      },
    }))
})
