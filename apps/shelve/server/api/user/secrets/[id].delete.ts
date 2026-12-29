import { idParamsSchema } from '~~/server/db/zod'

export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const { user } = await requireAuth(event)
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)
  const [deleted] = await db.delete(schema.personalSecrets)
    .where(and(eq(schema.personalSecrets.id, id), eq(schema.personalSecrets.userId, user.id)))
    .returning({ id: schema.personalSecrets.id })
  if (!deleted) throw createError({ statusCode: 404, statusMessage: 'Secret not found' })
  return deleted
})
