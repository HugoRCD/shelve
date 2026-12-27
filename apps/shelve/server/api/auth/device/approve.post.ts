import { z } from 'zod'
import { apiKeyScopesSchema } from '~~/server/db/zod'
import { approveDeviceAuth } from '~~/server/services/cli-device-auth'

const bodySchema = z.object({
  user_code: z.string().min(1),
  scopes: apiKeyScopesSchema,
})

export default defineEventHandler(async (event) => {
  const { user_code: userCode, scopes } = await readValidatedBody(event, bodySchema.parse)
  const { user } = await requireAuth(event)
  return approveDeviceAuth(event, user, userCode, scopes)
})
