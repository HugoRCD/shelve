import { z } from 'zod'
import { secretKeySchema, secretValueSchema } from '~~/server/db/zod'

const bodySchema = z.object({
  key: secretKeySchema,
  value: secretValueSchema,
  inOwnAgents: z.boolean().default(false),
})

export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const { user } = await requireAuth(event)
  return createPersonalSecret(event, user.id, await readValidatedBody(event, bodySchema.parse))
})
