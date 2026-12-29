import type { PersonalSecret } from '@types'

/** The user's own secrets, without their values. */
export default defineEventHandler(async (event): Promise<PersonalSecret[]> => {
  const { user } = await requireAuth(event)
  return listPersonalSecrets(user.id)
})
