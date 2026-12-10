import { TeamRole } from '@types'
import { idParamsSchema } from '~~/server/db/zod'

/**
 * Takes a member's API key off the team. A key that also reaches other teams the member is in keeps working there,
 * so one team's owner can't cut the member's access elsewhere. A key that reaches no other team is deleted.
 */
export default defineEventHandler(async (event): Promise<{ deleted: boolean }> => {
  const slug = await getTeamSlugFromEvent(event)
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.OWNER })
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)

  const apiKey = await db.query.apiKeys.findFirst({
    where: eq(schema.apiKeys.id, id),
    with: { user: { columns: { username: true, email: true } } },
  })
  const memberTeamIds = apiKey ? await getUserTeamIds(apiKey.referenceId) : []
  const reachedTeamIds = apiKey
    ? (await resolveApiKeyTeamIds(apiKey.scopes) ?? memberTeamIds).filter(teamId => memberTeamIds.includes(teamId))
    : []
  // Keys that don't reach the team, other teams' members' included, aren't this team's to revoke.
  if (!apiKey || !reachedTeamIds.includes(team.id)) throw createError({ statusCode: 404, statusMessage: 'API key not found' })

  // Restricting the key to the other teams it reaches keeps its project and environment scopes, so it never gains access.
  const otherTeamIds = reachedTeamIds.filter(teamId => teamId !== team.id)
  const deleted = !otherTeamIds.length
  if (deleted) {
    await db.delete(schema.apiKeys).where(eq(schema.apiKeys.id, apiKey.id))
  } else {
    await db.update(schema.apiKeys)
      .set({ scopes: { ...apiKey.scopes, teamIds: otherTeamIds } })
      .where(eq(schema.apiKeys.id, apiKey.id))
  }

  await logAudit(event, {
    teamId: team.id,
    action: 'token.revoke',
    resourceType: 'token',
    resourceId: apiKey.id,
    metadata: { name: apiKey.name, prefix: apiKey.start, username: apiKey.user.username, email: apiKey.user.email, deleted },
  })

  return { deleted }
})
