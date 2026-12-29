import { z } from 'zod'
import { secretValueSchema } from '~~/server/db/zod'
import { allowAgent } from '~~/server/services/cli-device-auth'

const bodySchema = z.object({
  user_code: z.string().min(1),
  number: z.number().int(),
  always: z.boolean().default(false),
  secrets: z.array(z.union([
    z.object({ key: z.string().min(1), value: secretValueSchema, for: z.enum(['project', 'team', 'you']).default('project') }),
    z.object({ key: z.string().min(1), fromProjectId: z.number().int() }),
    z.object({ key: z.string().min(1), from: z.enum(['team', 'you']) }),
  ])).max(100).default([])
    .refine(secrets => new Set(secrets.map(({ key }) => key)).size === secrets.length, 'Each secret can only be added once'),
})

/** Approves an agent's request with the number the agent shows, and saves the missing secrets the approver filled in. */
export default defineEventHandler(async (event) => {
  const { user_code: userCode, ...approval } = await readValidatedBody(event, bodySchema.parse)
  await requireAuth(event)
  return allowAgent(event, userCode, approval)
})
