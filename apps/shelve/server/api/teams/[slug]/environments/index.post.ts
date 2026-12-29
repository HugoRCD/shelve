import { z } from 'zod'
import { TeamRole } from '@types'

const createEnvironmentSchema = z.object({
  name: z.string().min(3).max(50),
  isProduction: z.boolean().default(false),
})

export default defineEventHandler(async (event) => {
  const slug = await getTeamSlugFromEvent(event)
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })

  const { name, isProduction } = await readValidatedBody(event, createEnvironmentSchema.parse)

  const environment = await new EnvironmentsService().createEnvironment({ name, isProduction, teamId: team.id })

  await logAudit(event, {
    teamId: team.id,
    action: 'environment.create',
    resourceType: 'environment',
    resourceId: environment.id,
    metadata: { name: environment.name, isProduction },
  })

  return {
    statusCode: 201,
    message: 'Environment created',
  }
})
