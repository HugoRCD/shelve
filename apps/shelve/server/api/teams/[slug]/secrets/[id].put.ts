import { TeamRole } from '@types'
import { idParamsSchema, teamSecretSchema } from '~~/server/db/zod'

/** Changes the projects a team secret reaches, and the values that are given. */
export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const { team } = await requireUserTeam(event, await getTeamSlugFromEvent(event), { minRole: TeamRole.ADMIN })
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse)
  await updateTeamSecret(event, team, id, await readValidatedBody(event, teamSecretSchema.parse))
  return { id }
})
