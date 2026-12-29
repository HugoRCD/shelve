import { secretKeySchema, teamSecretSchema } from '~~/server/db/zod'

/** Shares a new secret with some of the team's projects. Like for variables, any member can add one. */
export default defineEventHandler(async (event): Promise<{ id: number }> => {
  const { team } = await requireUserTeam(event, await getTeamSlugFromEvent(event))
  const { key, ...input } = await readValidatedBody(event, teamSecretSchema.extend({ key: secretKeySchema }).parse)
  return createTeamSecret(event, team, key, input)
})
