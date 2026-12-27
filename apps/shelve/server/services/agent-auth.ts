import type { H3Event } from 'h3'
import { and, eq, lt, sql } from 'drizzle-orm'
import type { AgentLoginInput, AgentLoginResponse, ApiKeyScopes, Environment, Project, Team, User } from '@types'
import type { RateLimit } from '../utils/rate-limit'

const AGENT_KEY_TTL_MS = 60 * 60 * 1000
/** Per client IP. Agents of one platform can share an address, and each CLI run signs in once. */
const AGENT_LOGIN_LIMIT: RateLimit = { max: 120, windowMs: 60 * 1000 }

/** Lets every agent with this identity read a project's variables in the given environments, without an API key. */
export async function trustAgent(event: H3Event, { identity, team, project, environments, user }: {
  identity: string
  team: Pick<Team, 'id'>
  project: Pick<Project, 'id' | 'name'>
  environments: Pick<Environment, 'id' | 'name'>[]
  user: Pick<User, 'id'>
}): Promise<{ id: number }> {
  const [created] = await db.insert(schema.trustedAgents)
    .values({ identity, teamId: team.id, projectId: project.id, environmentIds: environments.map(({ id }) => id), createdById: user.id })
    .onConflictDoNothing()
    .returning({ id: schema.trustedAgents.id })
  if (!created) {
    throw createError({ statusCode: 409, statusMessage: 'This agent is already trusted on the project. Remove it to change its environments.' })
  }

  await logAudit(event, {
    teamId: team.id,
    action: 'agent.create',
    resourceType: 'project',
    resourceId: project.id,
    metadata: { identity, projectId: project.id, projectName: project.name, environments: environments.map(({ name }) => name) },
  })

  return created
}

/**
 * The secrets a member lets agents they started use. The key acts as the admin who trusted the agent,
 * so their own secrets must never be used here.
 */
async function findOwnAgentSecrets(email: string, teamId: number): Promise<ApiKeyScopes['personalSecrets']> {
  const secrets = await db.select({ userId: schema.personalSecrets.userId, key: schema.personalSecrets.key })
    .from(schema.personalSecrets)
    .innerJoin(schema.users, eq(schema.users.id, schema.personalSecrets.userId))
    .innerJoin(schema.members, and(eq(schema.members.userId, schema.users.id), eq(schema.members.teamId, teamId)))
    .where(and(
      sql`lower(${schema.users.email}) = lower(${email})`,
      eq(schema.users.emailVerified, true),
      eq(schema.personalSecrets.inOwnAgents, true),
    ))
  // Emails that differ only in case can be two accounts.
  const [first] = secrets
  if (!first || secrets.some(({ userId }) => userId !== first.userId)) return undefined
  return { userId: first.userId, names: secrets.map(({ key }) => key) }
}

/** Exchanges a trusted agent's identity token for a read-only API key limited to its project and environments. */
export async function loginAgent(event: H3Event, input: AgentLoginInput): Promise<AgentLoginResponse> {
  const ip = getClientIp(event)
  await enforceRateLimit(`agent-login:ip:${ip ?? 'unknown'}`, AGENT_LOGIN_LIMIT, 'Too many agent logins.')

  const { identity, label, run, startedBy } = await verifyAgentToken(input.token, getAppOrigin(event))

  const [agent] = await db
    .select({
      id: schema.trustedAgents.id,
      teamId: schema.trustedAgents.teamId,
      projectId: schema.trustedAgents.projectId,
      projectName: schema.projects.name,
      environmentIds: schema.trustedAgents.environmentIds,
      createdById: schema.trustedAgents.createdById,
      memberId: schema.members.id,
    })
    .from(schema.trustedAgents)
    .innerJoin(schema.teams, eq(schema.teams.id, schema.trustedAgents.teamId))
    .innerJoin(schema.projects, eq(schema.projects.id, schema.trustedAgents.projectId))
    .leftJoin(schema.members, and(
      eq(schema.members.teamId, schema.trustedAgents.teamId),
      eq(schema.members.userId, schema.trustedAgents.createdById),
    ))
    .where(and(
      eq(schema.trustedAgents.identity, identity),
      eq(schema.teams.slug, input.team),
      // Like the CLI's project lookup, which ignores case.
      sql`lower(${schema.projects.name}) = lower(${input.project})`,
    ))

  // The same answer whether or not the team and project exist. The identity is the caller's own.
  if (!agent) throw createError({ statusCode: 403, statusMessage: 'Agent not trusted', data: { identity } })
  if (!agent.memberId) {
    throw createError({
      statusCode: 403,
      statusMessage: 'The member who trusted this agent left the team. Remove the agent and trust it again.',
      data: { identity },
    })
  }

  const user = await db.query.users.findFirst({ where: eq(schema.users.id, agent.createdById), columns: PUBLIC_USER_COLUMNS })
  if (!user) throw createError({ statusCode: 401, statusMessage: 'User not found' })

  const now = new Date()
  // Every login adds a key, so the agent's expired ones go first.
  await db.delete(schema.apiKeys).where(and(eq(schema.apiKeys.trustedAgentId, agent.id), lt(schema.apiKeys.expiresAt, now)))

  const { key, start, hashedKey } = await generateApiKey()
  const expiresAt = new Date(now.getTime() + AGENT_KEY_TTL_MS)
  const scopes: ApiKeyScopes = {
    permissions: ['read'],
    teamIds: [agent.teamId],
    projectIds: [agent.projectId],
    environmentIds: agent.environmentIds,
    personalSecrets: startedBy ? await findOwnAgentSecrets(startedBy, agent.teamId) : undefined,
  }
  const [created] = await db.insert(schema.apiKeys)
    .values({ key: hashedKey, start, name: label, referenceId: user.id, scopes, expiresAt, trustedAgentId: agent.id, agentRun: run })
    .returning({ id: schema.apiKeys.id })
  if (!created) throw createError({ statusCode: 500, statusMessage: 'Failed to create API key' })

  await db.update(schema.trustedAgents).set({ lastUsedAt: now }).where(eq(schema.trustedAgents.id, agent.id))

  // The audit entry names the agent, not the member its key acts as.
  event.context.auth = { user, apiKey: { id: created.id, start, name: label, scopes, agentRun: run } }
  await logAudit(event, {
    teamId: agent.teamId,
    action: 'agent.login',
    resourceType: 'project',
    resourceId: agent.projectId,
    metadata: { identity, projectId: agent.projectId, projectName: agent.projectName },
  })

  return { key, expiresAt: expiresAt.toISOString() }
}
