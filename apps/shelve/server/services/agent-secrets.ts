import type { H3Event } from 'h3'
import { and, eq, inArray } from 'drizzle-orm'
import type { Environment, Project, ShelveSyncConfig, Team, User } from '@types'
import { resolveSyncPolicy } from '@types'
import { logAudit } from './audit'
import { EncryptionService } from './encryption'
import { allowsPersonalSecrets, createPersonalSecret, createTeamSecret, listPersonalSecrets, listTeamSecrets, updateTeamSecret } from './shared-secrets'
import { VariablesService } from './variables'

type SecretsTarget = {
  user: Pick<User, 'id'>
  team: Pick<Team, 'id'>
  project: Pick<Project, 'id' | 'name'> & { syncPolicy: ShelveSyncConfig | null }
  environment: Pick<Environment, 'id' | 'name' | 'isProduction'>
  /** Whether the approver may change the team's secrets, and not only add some. */
  isAdmin: boolean
}

/**
 * A missing secret the approver fills in: typed for whoever may use it, copied from another project of the team,
 * or one that the team or the approver already has.
 */
export type SecretInput = { key: string } & (
  | { value: string, for: 'project' | 'team' | 'you' }
  | { fromProjectId: number }
  | { from: 'team' | 'you' }
)

/** What the approver can pick for a missing secret instead of typing it. */
export type SecretSource = { from: 'team' | 'you' } | { projectId: number, projectName: string }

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

/** Everything the target's project, team and approver have for `names`. */
async function lookUp(target: SecretsTarget, names: string[]) {
  const { user, team, project, environment, isAdmin } = target
  const values = names.length ? await findValues(target, names) : []
  const teamSecrets = (await listTeamSecrets(team.id)).filter(({ key }) => names.includes(key))
  const personal = allowsPersonalSecrets(environment, project.syncPolicy)
  const own = personal ? (await listPersonalSecrets(user.id)).map(({ key }) => key) : []

  const environments = await db.query.environments.findMany({ where: eq(schema.environments.teamId, team.id), columns: { id: true, name: true } })
  const isProtected = (id: number) =>
    !resolveSyncPolicy(environments.find(environment => environment.id === id)?.name ?? '', project.syncPolicy).allowPush

  return {
    values,
    teamSecrets,
    personal,
    describe(key: string): { exists: boolean, sources: SecretSource[] } {
      const shared = teamSecrets.find(secret => secret.key === key && secret.environmentIds.includes(environment.id))
      const found = values.filter(value => value.key === key)
      if (shared?.projectIds.includes(project.id) || found.some(({ projectId }) => projectId === project.id)) return { exists: true, sources: [] }
      return {
        exists: false,
        sources: [
          ...(own.includes(key) ? [{ from: 'you' as const }] : []),
          // Linking brings the secret's other environments too, so a project that protects one of them can't be linked here.
          ...(isAdmin && shared && !shared.environmentIds.some(isProtected) ? [{ from: 'team' as const }] : []),
          ...found.map(({ projectId, projectName }) => ({ projectId, projectName })),
        ],
      }
    },
  }
}

/** Which of `names` the project has, and who could provide the missing ones. No values. */
export async function describeSecrets(target: SecretsTarget, names: string[]) {
  const { personal, describe } = await lookUp(target, names)
  const { allowPush } = resolveSyncPolicy(target.environment.name, target.project.syncPolicy ?? undefined)
  return {
    /** False when the project protects this environment. */
    writable: allowPush,
    /** Whether the approver's own secrets can be used here. Never in production. */
    personal,
    secrets: names.map(key => ({ key, ...describe(key) })),
  }
}

/**
 * Saves the missing secrets the approver filled in. It only adds: a secret that has a value by now is refused,
 * so an agent's request can never replace one.
 *
 * @param requested - The names the agent asked for. No other name can be saved.
 * @returns The names of the approver's own secrets the agent may read
 */
export async function saveSecrets(event: H3Event, target: SecretsTarget, requested: string[], inputs: SecretInput[]): Promise<string[]> {
  if (!inputs.length) return []
  const { user, team, project, environment, isAdmin } = target
  const unknown = inputs.filter(({ key }) => !requested.includes(key))
  if (unknown.length) throw createError({ statusCode: 400, statusMessage: `The agent didn't ask for ${unknown.map(({ key }) => key).join(', ')}` })
  await assertPushAllowedForEnvironmentIds([environment.id], team.id, project.id)

  const { values, teamSecrets, personal, describe } = await lookUp(target, inputs.map(({ key }) => key))
  const existing = inputs.filter(({ key }) => describe(key).exists)
  if (existing.length) {
    throw createError({ statusCode: 409, statusMessage: `${existing.map(({ key }) => key).join(', ')} already has a value` })
  }

  // Like in Team → Secrets: linking a secret to one more project, or giving it a value here, changes it.
  const changed = inputs.filter(input => (('from' in input && input.from === 'team') || ('for' in input && input.for === 'team'))
    && teamSecrets.some(({ key }) => key === input.key))
  if (changed.length && !isAdmin) {
    throw createError({ statusCode: 403, statusMessage: `Only a team admin can change the team's ${changed.map(({ key }) => key).join(', ')}` })
  }

  // Everything that can be refused is checked before the first write.
  const encryption = new EncryptionService(event)
  const variables: { key: string, value: string }[] = []
  const reusedFrom: Record<string, string> = {}
  const forTeam: { key: string, value?: string }[] = []
  const forYou: { key: string, value?: string }[] = []
  for (const input of inputs) {
    const { key } = input
    const { sources } = describe(key)
    const has = (from: 'team' | 'you') => sources.some(source => 'from' in source && source.from === from)
    if ('fromProjectId' in input) {
      const source = values.find(value => value.key === key && value.projectId === input.fromProjectId)
      if (!source) throw createError({ statusCode: 404, statusMessage: `${key} is no longer in the project you picked` })
      variables.push({ key, value: await encryption.decrypt(source.projectId, source.value) })
      reusedFrom[key] = source.projectName
    } else if ('from' in input) {
      if (!has(input.from)) throw createError({ statusCode: 404, statusMessage: `${key} can't be used here anymore` })
      ;(input.from === 'team' ? forTeam : forYou).push({ key })
    } else if (input.for === 'project') {
      variables.push({ key, value: input.value })
    } else if (input.for === 'team') {
      if (teamSecrets.some(secret => secret.key === key && secret.environmentIds.includes(environment.id))) {
        throw createError({ statusCode: 409, statusMessage: `The team already shares ${key}` })
      }
      forTeam.push({ key, value: input.value })
    } else {
      if (!personal) throw createError({ statusCode: 403, statusMessage: 'Your own secrets can\'t be used in this environment' })
      if (has('you')) throw createError({ statusCode: 409, statusMessage: `You already have your own ${key}` })
      forYou.push({ key, value: input.value })
    }
  }

  for (const { key, value } of forTeam) {
    const added = value === undefined ? [] : [{ environmentId: environment.id, value }]
    const secret = teamSecrets.find(secret => secret.key === key)
    if (secret) await updateTeamSecret(event, team, secret.id, { projectIds: [...new Set([...secret.projectIds, project.id])], values: added })
    else await createTeamSecret(event, team, key, { projectIds: [project.id], values: added })
  }
  for (const { key, value } of forYou) {
    if (value !== undefined) await createPersonalSecret(event, user.id, { key, value })
  }

  if (variables.length) {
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
  return forYou.map(({ key }) => key)
}
