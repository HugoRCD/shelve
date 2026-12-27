import { z } from 'zod'
import { getRequestedSecrets } from '~~/server/services/cli-device-auth'

const querySchema = z.object({
  user_code: z.string().min(1),
})

/** The secrets an agent's app needs, for a member of the team it asks: which are missing, and who else has them. No values. */
export default defineEventHandler(async (event) => {
  const { user_code: userCode } = await getValidatedQuery(event, querySchema.parse)
  await requireAuth(event)
  return getRequestedSecrets(event, userCode)
})
