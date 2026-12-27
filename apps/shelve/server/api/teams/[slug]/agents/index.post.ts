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

  const [created] = await db.insert(schema.trustedAgents)
    .values({ identity, teamId: team.id, projectId: project.id, environmentIds: environments.map(({ id }) => id), createdById: user.id })
    .onConflictDoNothing()
    .returning({ id: schema.trustedAgents.id })
  if (!created) {
    throw createError({ statusCode: 409, statusMessage: 'This agent is already trusted on the project. Remove it to change its environments.' })
  }

  await logAudit(event, {
    teamId: team.id,
    action: 'agent.create',
    resourceType: 'project',
    resourceId: project.id,
    metadata: { identity, projectId: project.id, projectName: project.name, environments: environments.map(({ name }) => name) },
  })

  return created
})
