import type { ApiKey } from '@types'
import { isNull } from 'drizzle-orm'

export default defineEventHandler(async (event): Promise<ApiKey[]> => {
  const { user } = await requireAuth(event)

  return db.query.apiKeys.findMany({
    // Keys issued to trusted agents are managed from the team's Agents tab.
    where: and(eq(schema.apiKeys.referenceId, user.id), isNull(schema.apiKeys.trustedAgentId)),
    orderBy: (apiKeys, { desc }) => [desc(apiKeys.createdAt)],
    columns: {
      id: true,
      name: true,
      start: true,
      scopes: true,
      allowedCidrs: true,
      expiresAt: true,
      lastRequest: true,
      lastUsedIp: true,
      createdAt: true,
      updatedAt: true,
      referenceId: true,
    },
  })
})
