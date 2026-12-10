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

  // Locks the key until the revoke commits: two owners revoking it at once would otherwise both narrow it from the
  // same scopes, and the second write would give the first team its access back.
  const { apiKey, user, deleted } = await db.transaction(async (tx) => {
    const [apiKey] = await tx.select().from(schema.apiKeys).where(eq(schema.apiKeys.id, id)).for('update')
    const memberTeamIds = apiKey
      ? (await tx.query.members.findMany({ where: eq(schema.members.userId, apiKey.referenceId), columns: { teamId: true } })).map(member => member.teamId)
      : []
    const reachedTeamIds = apiKey
      ? (await resolveApiKeyTeamIds(apiKey.scopes, tx) ?? memberTeamIds).filter(teamId => memberTeamIds.includes(teamId))
      : []
    // Keys that don't reach the team, other teams' members' included, aren't this team's to revoke.
    if (!apiKey || !reachedTeamIds.includes(team.id)) throw createError({ statusCode: 404, statusMessage: 'API key not found' })

    // Read before the write, so a failed lookup can't turn a committed revoke into an error.
    const user = await tx.query.users.findFirst({
      where: eq(schema.users.id, apiKey.referenceId),
      columns: { username: true, email: true },
    })

    // Restricting the key to the other teams it reaches keeps its project and environment scopes, so it never gains access.
    const otherTeamIds = reachedTeamIds.filter(teamId => teamId !== team.id)
    if (otherTeamIds.length) {
      await tx.update(schema.apiKeys)
        .set({ scopes: { ...apiKey.scopes, teamIds: otherTeamIds } })
        .where(eq(schema.apiKeys.id, apiKey.id))
    } else {
      await tx.delete(schema.apiKeys).where(eq(schema.apiKeys.id, apiKey.id))
    }
    return { apiKey, user, deleted: !otherTeamIds.length }
  })

  await logAudit(event, {
    teamId: team.id,
    action: 'token.revoke',
    resourceType: 'token',
    resourceId: apiKey.id,
    metadata: { name: apiKey.name, prefix: apiKey.start, username: user?.username, email: user?.email, deleted },
  })

  return { deleted }
})
