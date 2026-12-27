import type { H3Event } from 'h3'
import { and, eq, inArray } from 'drizzle-orm'
import type { Environment, Project, ShelveSyncConfig, Team } from '@types'
import { resolveSyncPolicy } from '@types'
import { logAudit } from './audit'
import { EncryptionService } from './encryption'
import { VariablesService } from './variables'

type SecretsTarget = {
  team: Pick<Team, 'id'>
  project: Pick<Project, 'id' | 'name'> & { syncPolicy: ShelveSyncConfig | null }
  environment: Pick<Environment, 'id' | 'name'>
}

/** A missing secret the approver fills in: typed, or copied from another project of the team. */
export type SecretInput = { key: string } & ({ value: string } | { fromProjectId: number })

/** Where the team already has a value for these names. Only in the same environment, so development never gets a production value. */
function findValues({ team, environment }: SecretsTarget, names: string[]) {
  return db.select({
    key: schema.variables.key,
    value: schema.variableValues.value,
    projectId: schema.projects.id,
    projectName: schema.projects.name,
  })
    .from(schema.variableValues)
    .innerJoin(schema.variables, eq(schema.variables.id, schema.variableValues.variableId))
    .innerJoin(schema.projects, eq(schema.projects.id, schema.variables.projectId))
    .where(and(
      eq(schema.projects.teamId, team.id),
      eq(schema.variableValues.environmentId, environment.id),
      inArray(schema.variables.key, names),
    ))
    .orderBy(schema.projects.name)
}

/** Which of `names` the project has, and which other projects could provide the missing ones. No values. */
export async function describeSecrets(target: SecretsTarget, names: string[]) {
  const found = names.length ? await findValues(target, names) : []
  const { allowPush } = resolveSyncPolicy(target.environment.name, target.project.syncPolicy ?? undefined)
  return {
    /** False when the project protects this environment. */
    writable: allowPush,
    secrets: names.map((key) => {
      const values = found.filter(value => value.key === key)
      const exists = values.some(({ projectId }) => projectId === target.project.id)
      return {
        key,
        exists,
        sources: exists ? [] : values.map(({ projectId, projectName }) => ({ projectId, projectName })),
      }
    }),
  }
}

/**
 * Saves the missing secrets the approver filled in. It only adds: a secret that has a value by now is refused,
 * so an agent's request can never replace one.
 *
 * @param requested - The names the agent asked for. No other name can be saved.
 */
export async function saveSecrets(event: H3Event, target: SecretsTarget, requested: string[], inputs: SecretInput[]): Promise<void> {
  if (!inputs.length) return
  const { team, project, environment } = target
  const unknown = inputs.filter(({ key }) => !requested.includes(key))
  if (unknown.length) throw createError({ statusCode: 400, statusMessage: `The agent didn't ask for ${unknown.map(({ key }) => key).join(', ')}` })
  await assertPushAllowedForEnvironmentIds([environment.id], team.id, project.id)

  const found = await findValues(target, inputs.map(({ key }) => key))
  const existing = found.filter(({ projectId }) => projectId === project.id)
  if (existing.length) {
    throw createError({ statusCode: 409, statusMessage: `${existing.map(({ key }) => key).join(', ')} already has a value` })
  }

  const encryption = new EncryptionService(event)
  const variables: { key: string, value: string }[] = []
  const reusedFrom: Record<string, string> = {}
  for (const input of inputs) {
    if ('value' in input) {
      variables.push(input)
      continue
    }
    const source = found.find(({ key, projectId }) => key === input.key && projectId === input.fromProjectId)
    if (!source) throw createError({ statusCode: 404, statusMessage: `${input.key} is no longer in the project you picked` })
    variables.push({ key: input.key, value: await encryption.decrypt(source.projectId, source.value) })
    reusedFrom[input.key] = source.projectName
  }

  const variablesService = new VariablesService(event)
  await variablesService.createVariables(event, { projectId: project.id, autoUppercase: false, environmentIds: [environment.id], variables })
  variablesService.incrementStatAsync(team.id, 'push')

  await logAudit(event, {
    teamId: team.id,
    action: 'variables.create',
    resourceType: 'project',
    resourceId: project.id,
    metadata: {
      keys: variables.map(({ key }) => key),
      environmentIds: [environment.id],
      projectName: project.name,
      source: 'agent-approval',
      ...(Object.keys(reusedFrom).length && { reusedFrom }),
    },
  })
}
