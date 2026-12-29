import { z } from 'zod'
import { idParamsSchema, secretValueSchema } from '~~/server/db/zod'

const bodySchema = z.object({
  value: secretValueSchema.optional(),
  inOwnAgents: z.boolean().optional(),
})

export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const { user } = await requireAuth(event)
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)
  const { value, inOwnAgents } = await readValidatedBody(event, bodySchema.parse)

  const [updated] = await db.update(schema.personalSecrets)
    .set({
      value: value && await new EncryptionService(event).encryptFor(`user:${user.id}`, value),
      inOwnAgents,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.personalSecrets.id, id), eq(schema.personalSecrets.userId, user.id)))
    .returning({ id: schema.personalSecrets.id })
  if (!updated) throw createError({ statusCode: 404, statusMessage: 'Secret not found' })
  return updated
})
