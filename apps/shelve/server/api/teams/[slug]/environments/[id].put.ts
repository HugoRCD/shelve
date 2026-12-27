import { z } from 'zod'
import { TeamRole } from '@types'
import { idParamsSchema } from '~~/server/db/zod'

const updateEnvironmentSchema = z.object({
  name: z.string().min(3).max(50),
  isProduction: z.boolean().optional(),
})

export default defineEventHandler(async (event) => {
  const slug = await getTeamSlugFromEvent(event)
  const { team } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })

  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)
  const { name, isProduction } = await readValidatedBody(event, updateEnvironmentSchema.parse)

  const { environment, previous } = await new EnvironmentsService().updateEnvironment({ id, teamId: team.id, name, isProduction })

  await logAudit(event, {
    teamId: team.id,
    action: 'environment.update',
    resourceType: 'environment',
    resourceId: environment.id,
    metadata: {
      name: environment.name,
      previousName: previous.name,
      // Only when it changed: unmarking lets personal secrets in, so the log must show it.
      ...(environment.isProduction !== previous.isProduction && { isProduction: environment.isProduction }),
    },
  })

  return {
    statusCode: 204,
    message: 'Environment updated',
  }
})
