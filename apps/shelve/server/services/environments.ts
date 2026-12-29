import type { Environment, CreateEnvironmentInput, UpdateEnvironmentInput } from '@types'
import { EnvType } from '@types'
import { isNotNull, notInArray } from 'drizzle-orm'

export class EnvironmentsService {

  async createEnvironment(input: CreateEnvironmentInput): Promise<Environment> {
    const [environment] = await db.insert(schema.environments)
      .values(input)
      .returning()

    if (!environment) throw createError({ statusCode: 422, statusMessage: 'Failed to create environment' })
    await clearCache('Environments', input.teamId)

    return environment
  }

  getEnvironments = withCache('Environments', async (teamId: number) => {
    return await db.query.environments.findMany({
      where: eq(schema.environments.teamId, teamId)
    })
  })

  async getEnvironment(name: string, teamId: number): Promise<Environment> {
    const environment = await db.query.environments.findFirst({
      where: and(eq(schema.environments.teamId, teamId), eq(schema.environments.name, name))
    })

    if (!environment) throw createError({ statusCode: 404, statusMessage: 'Environment not found' })

    return environment
  }

  /** Updates the environment and carries the new name into every project's sync policy, so its protection follows it. */
  async updateEnvironment(input: UpdateEnvironmentInput): Promise<{ environment: Environment, previous: Pick<Environment, 'name' | 'isProduction'> }> {
    const { environment, previous, updatedProjectIds } = await db.transaction(async (tx) => {
      const previous = await tx.query.environments.findFirst({
        where: and(eq(schema.environments.id, input.id), eq(schema.environments.teamId, input.teamId)),
        columns: { name: true, isProduction: true },
      })
      if (!previous) throw createError({ statusCode: 404, statusMessage: 'Environment not found' })

      const [environment] = await tx.update(schema.environments)
        .set({ name: input.name, isProduction: input.isProduction })
        .where(and(eq(schema.environments.id, input.id), eq(schema.environments.teamId, input.teamId)))
        .returning()
      if (!environment) throw createError({ statusCode: 404, statusMessage: 'Environment not found' })

      const projects = await tx.query.projects.findMany({
        where: and(eq(schema.projects.teamId, input.teamId), isNotNull(schema.projects.syncPolicy)),
        columns: { id: true, syncPolicy: true },
      })
      const updatedProjectIds: number[] = []
      for (const project of projects) {
        const syncPolicy = renameEnvironmentInSyncPolicy(project.syncPolicy, previous.name, environment.name)
        if (syncPolicy === project.syncPolicy) continue
        await tx.update(schema.projects).set({ syncPolicy }).where(eq(schema.projects.id, project.id))
        updatedProjectIds.push(project.id)
      }

      return { environment, previous, updatedProjectIds }
    })

    // Clear the caches once the change is committed, or a concurrent read could cache the old rows again.
    await clearCache('Environments', input.teamId)
    if (updatedProjectIds.length) await clearCache('Projects', input.teamId)
    for (const projectId of updatedProjectIds) await clearCache('Project', projectId)

    return { environment, previous }
  }

  /**
   * The environments where personal secrets apply although they may be production: a member has a personal secret,
   * and no admin has confirmed the marks yet. Leaves out the ones Shelve creates for development and previews.
   */
  async getUnreviewedEnvironments(teamId: number): Promise<string[]> {
    // From the database, not the cached team, so a confirmation applies right away.
    const team = await db.query.teams.findFirst({ where: eq(schema.teams.id, teamId), columns: { productionReviewedAt: true } })
    if (!team || team.productionReviewedAt) return []

    const environments = await db.query.environments.findMany({
      where: and(
        eq(schema.environments.teamId, teamId),
        eq(schema.environments.isProduction, false),
        notInArray(schema.environments.name, [EnvType.DEVELOPMENT, EnvType.PREVIEW]),
      ),
      columns: { name: true },
      orderBy: (environments, { asc }) => [asc(environments.name)],
    })
    if (!environments.length) return []

    const [personal] = await db.select({ id: schema.personalSecrets.id })
      .from(schema.personalSecrets)
      .innerJoin(schema.members, eq(schema.members.userId, schema.personalSecrets.userId))
      .where(eq(schema.members.teamId, teamId))
      .limit(1)
    return personal ? environments.map(({ name }) => name) : []
  }

  async initializeBaseEnvironments(teamId: number): Promise<void> {
    const baseEnvironments = Object.values(EnvType).map(name => ({
      teamId,
      name,
      isProduction: name === EnvType.PRODUCTION,
    }))

    await db.insert(schema.environments).values(baseEnvironments)
  }

}
