import { z } from 'zod'

const bodySchema = z.object({
  token: z.string().min(1).max(8192),
  team: z.string().min(1).max(50),
  project: z.string().min(1).max(50),
})

export default defineEventHandler(async (event) => {
  return loginAgent(event, await readValidatedBody(event, bodySchema.parse))
})
