import type { H3Event } from 'h3'
import { and, eq, inArray } from 'drizzle-orm'
import type { ApiKeyScopes, Environment, EnvVarExport, PersonalSecret, Project, ShelveSyncConfig, Team, TeamSecret } from '@types'
import { resolveSyncPolicy } from '@types'
import { EncryptionService } from './encryption'

type TeamSecretInput = {
  projectIds: number[]
  /** A null value removes the environment's value. */
  values: { environmentId: number, value: string | null }[]
}

/** Personal secrets stay out of the environments marked as production, and out of those the project protects. */
export function allowsPersonalSecrets({ name, isProduction }: Pick<Environment, 'name' | 'isProduction'>, syncPolicy?: ShelveSyncConfig | null): boolean {
  return !isProduction && resolveSyncPolicy(name, syncPolicy).allowPush
}

/**
 * The values a project's environment gets from its team and, when `personal` is set, from one person.
 * The person must still be a member of the team.
 */
export async function readSharedSecrets(event: H3Event, { team, project, environment }: {
  team: Pick<Team, 'id'>
  project: Pick<Project, 'id'>
  environment: Pick<Environment, 'id'>
}, personal: ApiKeyScopes['personalSecrets']): Promise<{ team: EnvVarExport[], personal: EnvVarExport[] }> {
  const encryption = new EncryptionService(event)

  const teamRows = await db.select({ key: schema.teamSecrets.key, value: schema.teamSecretValues.value })
    .from(schema.teamSecrets)
    .innerJoin(schema.teamSecretProjects, eq(schema.teamSecretProjects.teamSecretId, schema.teamSecrets.id))
    .innerJoin(schema.teamSecretValues, eq(schema.teamSecretValues.teamSecretId, schema.teamSecrets.id))
    .where(and(
      eq(schema.teamSecrets.teamId, team.id),
      eq(schema.teamSecretProjects.projectId, project.id),
      eq(schema.teamSecretValues.environmentId, environment.id),
    ))
  const teamSecrets = await Promise.all(teamRows.map(async ({ key, value }) =>
    ({ key, value: await encryption.decryptFor(`team:${team.id}`, value), sharedBy: 'team' as const })))

  if (!personal || personal.names?.length === 0) return { team: teamSecrets, personal: [] }
  // Read from the database, not the caches, so marking or protecting an environment applies right away.
  const current = await db.query.environments.findFirst({
    where: and(eq(schema.environments.id, environment.id), eq(schema.environments.teamId, team.id)),
    columns: { name: true, isProduction: true },
  })
  const policy = await db.query.projects.findFirst({ where: eq(schema.projects.id, project.id), columns: { syncPolicy: true } })
  if (!current || !allowsPersonalSecrets(current, policy?.syncPolicy)) return { team: teamSecrets, personal: [] }

  const personalRows = await db.select({ key: schema.personalSecrets.key, value: schema.personalSecrets.value })
    .from(schema.personalSecrets)
    .innerJoin(schema.members, and(eq(schema.members.userId, schema.personalSecrets.userId), eq(schema.members.teamId, team.id)))
    .where(and(
      eq(schema.personalSecrets.userId, personal.userId),
      personal.names && inArray(schema.personalSecrets.key, personal.names),
    ))
  return {
    team: teamSecrets,
    personal: await Promise.all(personalRows.map(async ({ key, value }) =>
      ({ key, value: await encryption.decryptFor(`user:${personal.userId}`, value), sharedBy: 'you' as const }))),
  }
}

export async function listTeamSecrets(teamId: number): Promise<TeamSecret[]> {
  const secrets = await db.query.teamSecrets.findMany({
    where: eq(schema.teamSecrets.teamId, teamId),
    orderBy: (secrets, { asc }) => [asc(secrets.key)],
    with: { values: { columns: { environmentId: true } }, projects: { columns: { projectId: true } } },
  })
  return secrets.map(({ id, key, updatedAt, values, projects }) => ({
    id,
    key,
    updatedAt,
    environmentIds: values.map(({ environmentId }) => environmentId),
    projectIds: projects.map(({ projectId }) => projectId),
  }))
}

/** Throws unless the projects and environments are the team's, and none of these projects protects one of these environments. */
async function assertCanReach(teamId: number, projectIds: number[], environmentIds: number[]): Promise<void> {
  const found = environmentIds.length
    ? await db.query.environments.findMany({
      where: and(eq(schema.environments.teamId, teamId), inArray(schema.environments.id, environmentIds)),
      columns: { id: true },
    })
    : []
  if (found.length !== new Set(environmentIds).size) throw createError({ statusCode: 404, statusMessage: 'Environment not found' })
  if (!projectIds.length) return

  const projects = await db.query.projects.findMany({
    where: and(eq(schema.projects.teamId, teamId), inArray(schema.projects.id, projectIds)),
    columns: { id: true },
  })
  if (projects.length !== new Set(projectIds).size) throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  for (const id of projectIds) await assertPushAllowedForEnvironmentIds(environmentIds, teamId, id)
}

async function projectNames(projectIds: number[]): Promise<string[]> {
  if (!projectIds.length) return []
  const projects = await db.query.projects.findMany({ where: inArray(schema.projects.id, projectIds), columns: { name: true } })
  return projects.map(({ name }) => name)
}

export async function createTeamSecret(event: H3Event, team: Pick<Team, 'id'>, key: string, { projectIds, values }: TeamSecretInput): Promise<{ id: number }> {
  const environmentIds = values.map(({ environmentId }) => environmentId)
  await assertCanReach(team.id, projectIds, environmentIds)
  const rows = await encryptValues(event, team.id, values)

  const id = await db.transaction(async (tx) => {
    const [secret] = await tx.insert(schema.teamSecrets).values({ teamId: team.id, key }).onConflictDoNothing().returning({ id: schema.teamSecrets.id })
    if (!secret) throw createError({ statusCode: 409, statusMessage: `The team already shares ${key}` })
    if (rows.length) await tx.insert(schema.teamSecretValues).values(rows.map(row => ({ ...row, teamSecretId: secret.id })))
    if (projectIds.length) await tx.insert(schema.teamSecretProjects).values(projectIds.map(projectId => ({ teamSecretId: secret.id, projectId })))
    return secret.id
  })

  await logAudit(event, {
    teamId: team.id,
    action: 'secret.create',
    resourceType: 'secret',
    resourceId: id,
    metadata: { key, environmentIds, projects: await projectNames(projectIds) },
  })
  return { id }
}

/** Sets which projects a team secret reaches, and the values that are given. The other values stay. */
export async function updateTeamSecret(event: H3Event, team: Pick<Team, 'id'>, id: number, { projectIds, values }: TeamSecretInput): Promise<void> {
  const secret = await db.query.teamSecrets.findFirst({
    where: and(eq(schema.teamSecrets.id, id), eq(schema.teamSecrets.teamId, team.id)),
    with: { values: { columns: { environmentId: true } }, projects: { columns: { projectId: true } } },
  })
  if (!secret) throw createError({ statusCode: 404, statusMessage: 'Secret not found' })

  const linked = secret.projects.map(({ projectId }) => projectId)
  const added = projectIds.filter(projectId => !linked.includes(projectId))
  const removed = linked.filter(projectId => !projectIds.includes(projectId))
  const changedEnvironments = values.map(({ environmentId }) => environmentId)
  const cleared = values.filter(({ value }) => value === null).map(({ environmentId }) => environmentId)
  // Every project gets the new values, and a newly linked one also gets those that stay.
  await assertCanReach(team.id, projectIds, changedEnvironments)
  const kept = secret.values.map(({ environmentId }) => environmentId).filter(environmentId => !cleared.includes(environmentId))
  await assertCanReach(team.id, added, kept)
  const rows = await encryptValues(event, team.id, values)

  await db.transaction(async (tx) => {
    await tx.update(schema.teamSecrets).set({ updatedAt: new Date() }).where(eq(schema.teamSecrets.id, id))
    if (cleared.length) {
      await tx.delete(schema.teamSecretValues)
        .where(and(eq(schema.teamSecretValues.teamSecretId, id), inArray(schema.teamSecretValues.environmentId, cleared)))
    }
    for (const { environmentId, value } of rows) {
      await tx.insert(schema.teamSecretValues)
        .values({ teamSecretId: id, environmentId, value })
        .onConflictDoUpdate({ target: [schema.teamSecretValues.teamSecretId, schema.teamSecretValues.environmentId], set: { value, updatedAt: new Date() } })
    }
    if (removed.length) {
      await tx.delete(schema.teamSecretProjects)
        .where(and(eq(schema.teamSecretProjects.teamSecretId, id), inArray(schema.teamSecretProjects.projectId, removed)))
    }
    if (added.length) {
      await tx.insert(schema.teamSecretProjects).values(added.map(projectId => ({ teamSecretId: id, projectId }))).onConflictDoNothing()
    }
  })

  await logAudit(event, {
    teamId: team.id,
    action: 'secret.update',
    resourceType: 'secret',
    resourceId: id,
    metadata: { key: secret.key, environmentIds: changedEnvironments, projects: await projectNames(projectIds) },
  })
}

async function encryptValues(event: H3Event, teamId: number, values: TeamSecretInput['values']) {
  const encryption = new EncryptionService(event)
  const rows: { environmentId: number, value: string }[] = []
  for (const { environmentId, value } of values) {
    if (value !== null) rows.push({ environmentId, value: await encryption.encryptFor(`team:${teamId}`, value) })
  }
  return rows
}

export function listPersonalSecrets(userId: number): Promise<PersonalSecret[]> {
  return db.query.personalSecrets.findMany({
    where: eq(schema.personalSecrets.userId, userId),
    orderBy: (secrets, { asc }) => [asc(secrets.key)],
    columns: { id: true, key: true, inOwnAgents: true, updatedAt: true },
  })
}

export async function createPersonalSecret(event: H3Event, userId: number, { key, value, inOwnAgents = false }: {
  key: string
  value: string
  inOwnAgents?: boolean
}): Promise<{ id: number }> {
  const encrypted = await new EncryptionService(event).encryptFor(`user:${userId}`, value)
  const [created] = await db.insert(schema.personalSecrets)
    .values({ userId, key, value: encrypted, inOwnAgents })
    .onConflictDoNothing()
    .returning({ id: schema.personalSecrets.id })
  if (!created) throw createError({ statusCode: 409, statusMessage: `You already have your own ${key}` })
  return created
}
