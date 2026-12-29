import { z } from 'zod'
import { inArray } from 'drizzle-orm'
import { TeamRole } from '@types'

const bodySchema = z.object({
  identity: z.string().trim().max(512).refine(isAgentIdentity, 'Paste the identity that `shelve doctor` prints inside the agent'),
  projectId: z.number().int().positive(),
  environmentIds: z.array(z.number().int().positive()).min(1),
})

/** Lets a cloud agent read a project's variables in the given environments, without an API key. */
export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const slug = await getTeamSlugFromEvent(event)
  const { user, team } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })
  const { identity, projectId, environmentIds } = await readValidatedBody(event, bodySchema.parse)

  const project = await new ProjectsService().getProjectForTeam(projectId, team.id)
  const environments = await db.query.environments.findMany({
    where: and(eq(schema.environments.teamId, team.id), inArray(schema.environments.id, environmentIds)),
    columns: { id: true, name: true },
  })
  if (environments.length !== new Set(environmentIds).size) {
    throw createError({ statusCode: 404, statusMessage: 'Environment not found' })
  }

  return trustAgent(event, { identity, team, project, environments, user })
})
