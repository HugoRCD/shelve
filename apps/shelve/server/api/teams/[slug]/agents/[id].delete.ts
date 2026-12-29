import { TeamRole } from '@types'
import { idParamsSchema } from '~~/server/db/zod'

/** Stops trusting an agent. The keys it holds are deleted with it, so its next request is refused. */
export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const slug = await getTeamSlugFromEvent(event)
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)

  const [deleted] = await db.delete(schema.trustedAgents)
    .where(and(eq(schema.trustedAgents.id, id), eq(schema.trustedAgents.teamId, team.id)))
    .returning()
  if (!deleted) throw createError({ statusCode: 404, statusMessage: 'Trusted agent not found' })

  await logAudit(event, {
    teamId: team.id,
    action: 'agent.delete',
    resourceType: 'project',
    resourceId: deleted.projectId,
    metadata: { identity: deleted.identity, projectId: deleted.projectId },
  })

  return { id: deleted.id }
})
