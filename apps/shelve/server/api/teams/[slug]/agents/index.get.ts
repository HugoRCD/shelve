import type { TrustedAgent } from '@types'
import { TeamRole } from '@types'

export default defineEventHandler(async (event): Promise<TrustedAgent[]> => {
  const slug = await getTeamSlugFromEvent(event)
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })

  return db.query.trustedAgents.findMany({
    where: eq(schema.trustedAgents.teamId, team.id),
    orderBy: (agents, { desc }) => [desc(agents.createdAt)],
    columns: { id: true, identity: true, environmentIds: true, lastUsedAt: true, createdAt: true },
    with: {
      project: { columns: { id: true, name: true } },
      createdBy: { columns: { id: true, username: true, avatar: true } },
    },
  })
})
