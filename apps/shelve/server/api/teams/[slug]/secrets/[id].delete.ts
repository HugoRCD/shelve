import { TeamRole } from '@types'
import { idParamsSchema } from '~~/server/db/zod'

export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const { team } = await requireUserTeam(event, await getTeamSlugFromEvent(event), { minRole: TeamRole.OWNER })
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)

  const [deleted] = await db.delete(schema.teamSecrets)
    .where(and(eq(schema.teamSecrets.id, id), eq(schema.teamSecrets.teamId, team.id)))
    .returning()
  if (!deleted) throw createError({ statusCode: 404, statusMessage: 'Secret not found' })

  await logAudit(event, { teamId: team.id, action: 'secret.delete', resourceType: 'secret', resourceId: id, metadata: { key: deleted.key } })
  return { id }
})
