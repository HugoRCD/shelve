import type { UpdateVariableInput, CreateVariablesInput, Variable } from '@types'
import type { H3Event } from 'h3'
import { GithubService, assertGithubSecretNames, requireGithubToken } from './github'
import type { SecretsTarget } from './github'
import { ProjectsService } from './projects'
import { EncryptionService } from './encryption'

export class VariablesService {

  private readonly encryption: EncryptionService

  constructor(event: H3Event) {
    this.encryption = new EncryptionService(event)
  }

  incrementStatAsync(teamId: number, action: 'push' | 'pull') {
    Promise.resolve().then(async () => {
      try {
        await db.insert(schema.teamStats)
          .values({
            teamId,
            [`${action}Count`]: 1
          })
          .onConflictDoUpdate({
            target: [schema.teamStats.teamId],
            set: {
              [`${action}Count`]: sql`${schema.teamStats[`${action}Count`]} + 1`,
              updatedAt: new Date()
            }
          })
          .catch((error) => {
            console.error('Failed to increment stat', error)
          })
      } catch { /* empty */ }
    })
  }


  private async findVariableById(tx: any, id: number) {
    return await tx.query.variables.findFirst({
      where: eq(schema.variables.id, id),
    })
  }

  private async decryptVariable(variable: Variable): Promise<Variable> {
    return {
      ...variable,
      values: await Promise.all(
        variable.values.map(async v => ({
          ...v,
          value: await this.encryption.decrypt(variable.projectId, v.value)
        }))
      )
    }
  }

  // Public methods

  /** Keys of `input` that already have a different value in one of its environments. */
  async findChangedValues(input: Pick<CreateVariablesInput, 'projectId' | 'autoUppercase' | 'environmentIds' | 'variables'>): Promise<string[]> {
    const { projectId, autoUppercase = true, environmentIds } = input
    const values = new Map(input.variables.map(v => [autoUppercase ? v.key.toUpperCase() : v.key, v.value]))
    const stored = await db.select({ key: schema.variables.key, value: schema.variableValues.value })
      .from(schema.variableValues)
      .innerJoin(schema.variables, eq(schema.variables.id, schema.variableValues.variableId))
      .where(and(
        eq(schema.variables.projectId, projectId),
        inArray(schema.variables.key, [...values.keys()]),
        inArray(schema.variableValues.environmentId, environmentIds),
      ))
    const changed = new Set<string>()
    // One at a time, like `createVariables`: pglite has a single connection and the encryption service queries it.
    for (const row of stored) {
      if (!changed.has(row.key) && await this.encryption.decrypt(projectId, row.value) !== values.get(row.key)) changed.add(row.key)
    }
    return [...changed]
  }

  async createVariables(event: H3Event, input: CreateVariablesInput): Promise<void> {
    const { projectId, variables: varsToCreate, autoUppercase = true, environmentIds, syncWithGitHub } = input

    // Check GitHub access before saving, so a sync the user may not do saves nothing.
    const variablesToSend = varsToCreate.map(v => ({ key: autoUppercase ? v.key.toUpperCase() : v.key, value: v.value }))
    let githubTarget: SecretsTarget | undefined
    if (syncWithGitHub) {
      const { user } = await requireAuth(event)
      const githubToken = requireGithubToken(await getGithubToken(event))
      assertGithubSecretNames(variablesToSend.map(({ key }) => key))
      const project = await new ProjectsService().getProject(projectId)
      if (!project || !project.repository) throw createError({ statusCode: 400, statusMessage: 'No GitHub repository linked to this project.' })
      githubTarget = await new GithubService(event).getSecretsTarget(user.id, project.repository, githubToken)
    }

    // Encrypt outside the transaction: this.encryption uses the global `db`
    // pool, and several drivers (pglite, libSQL) only expose a single
    // connection — calling another query while a tx holds it deadlocks.
    // Also serialize the encrypt calls so we provision the project DEK once
    // (concurrent first-writes would each generate a different DEK and
    // race on `projects.encryptedDek`, leaving some values unreadable).
    const preparedVariables = []
    for (const variable of varsToCreate) {
      preparedVariables.push({
        key: autoUppercase ? variable.key.toUpperCase() : variable.key,
        description: variable.description,
        encryptedValue: await this.encryption.encrypt(projectId, variable.value),
      })
    }

    await db.transaction(async (tx) => {
      const variableRecords = await Promise.all(
        preparedVariables.map(async ({ key, description }) => {
          const existing = await tx.query.variables.findFirst({
            where: and(
              eq(schema.variables.projectId, projectId),
              eq(schema.variables.key, key)
            )
          })

          if (existing) {
            if (description !== undefined) {
              await tx.update(schema.variables)
                .set({ description })
                .where(eq(schema.variables.id, existing.id))
            }
            return existing
          }

          const [created] = await tx.insert(schema.variables)
            .values({ projectId, key, description: description || null })
            .returning()

          return created
        })
      )

      const variableValues = variableRecords.flatMap(variable => {
        const preparedVar = preparedVariables.find(v => v.key === variable.key)
        if (!preparedVar) return []

        return environmentIds.map(environmentId => ({
          variableId: variable.id,
          environmentId,
          value: preparedVar.encryptedValue
        }))
      })

      if (variableValues.length > 0) {
        await tx.insert(schema.variableValues)
          .values(variableValues)
          .onConflictDoUpdate({
            target: [
              schema.variableValues.variableId,
              schema.variableValues.environmentId
            ],
            set: {
              value: sql`EXCLUDED.value`,
              updatedAt: new Date()
            }
          })
      }
    })

    if (githubTarget) {
      await new GithubService(event).pushSecrets(githubTarget, variablesToSend)
    }
  }

  async updateVariable(input: UpdateVariableInput): Promise<void> {
    const { id, key, values, autoUppercase = true, description, groupId } = input

    const existingVariable = await db.query.variables.findFirst({
      where: eq(schema.variables.id, id),
    })
    if (!existingVariable) throw createError({ statusCode: 404, statusMessage: `Variable not found with id ${id}` })

    // Encrypt before the transaction (see createVariables).
    const encryptedValues = []
    for (const valueInput of values) {
      encryptedValues.push({
        environmentId: valueInput.environmentId,
        value: await this.encryption.encrypt(existingVariable.projectId, valueInput.value),
      })
    }

    await db.transaction(async (tx) => {
      const updatedKey = autoUppercase ? key.toUpperCase() : key
      const updates: Record<string, unknown> = {}

      if (updatedKey !== existingVariable.key) updates.key = updatedKey
      if (description !== undefined) updates.description = description
      if (groupId !== undefined) updates.groupId = groupId

      if (Object.keys(updates).length > 0) {
        await tx.update(schema.variables)
          .set(updates)
          .where(eq(schema.variables.id, id))
      }

      for (const ev of encryptedValues) {
        await this.upsertVariableValue(tx, id, ev.environmentId, ev.value)
      }
    })
  }

  async getVariables(projectId: number, environmentId?: number) {
    const variables: Variable[] = await db.query.variables.findMany({
      where: eq(schema.variables.projectId, projectId),
      with: {
        group: true,
        values: {
          with: {
            environment: true
          }
        }
      }
    })

    return environmentId
      ? variables.filter(v => v.values.some(val => val.environmentId === environmentId))
      : variables
  }

  private async requireVariablesInProject(projectId: number, variableIds: number[]): Promise<void> {
    const found = await db.query.variables.findMany({
      where: and(
        eq(schema.variables.projectId, projectId),
        inArray(schema.variables.id, variableIds),
      ),
      columns: { id: true },
    })
    if (found.length !== variableIds.length) {
      throw createError({ statusCode: 404, statusMessage: 'One or more variables not found' })
    }
  }

  async bulkAssignGroup(projectId: number, variableIds: number[], groupId: number | null): Promise<void> {
    if (!variableIds.length) return

    await this.requireVariablesInProject(projectId, variableIds)

    await db.update(schema.variables)
      .set({ groupId })
      .where(and(
        eq(schema.variables.projectId, projectId),
        inArray(schema.variables.id, variableIds),
      ))
  }

  async deleteVariable(id: number): Promise<void> {
    const [deleted] = await db.delete(schema.variables)
      .where(eq(schema.variables.id, id))
      .returning()

    if (!deleted) throw createError({ statusCode: 404, statusMessage: `Variable not found with id ${id}` })
  }

  /** Deletes the variables and returns the keys that were deleted. */
  async deleteVariablesInProject(projectId: number, variableIds: number[]): Promise<string[]> {
    if (!variableIds.length) return []

    await this.requireVariablesInProject(projectId, variableIds)

    const deleted = await db.delete(schema.variables)
      .where(and(
        eq(schema.variables.projectId, projectId),
        inArray(schema.variables.id, variableIds),
      ))
      .returning({ key: schema.variables.key })
    return deleted.map(variable => variable.key)
  }

  async decryptVariables(variables: Variable[]): Promise<Variable[]> {
    return await Promise.all(variables.map(v => this.decryptVariable(v)))
  }

  private async upsertVariableValue(tx: any, variableId: number, environmentId: number, value: string) {
    return await tx.insert(schema.variableValues)
      .values({
        variableId,
        environmentId,
        value
      })
      .onConflictDoUpdate({
        target: [
          schema.variableValues.variableId,
          schema.variableValues.environmentId
        ],
        set: { value }
      })
  }


}
