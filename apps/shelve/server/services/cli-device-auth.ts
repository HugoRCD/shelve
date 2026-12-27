import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { and, eq, isNotNull, lt, sql } from 'drizzle-orm'
import type { ApiKeyScopes, User } from '@types'
import { TeamRole } from '@types'
import { cliDeviceAuth } from '../db/schema'
import type { CliAgentRequest, CliDeviceClientMeta } from '../db/schema'
import { verifyAgentToken } from '../utils/agent-identity'
import { generateApiKey, hashToken, safeEqualHex } from '../utils/api-keys'
import { getAppOrigin } from '../utils/app-origin'
import { requireUserTeam } from '../utils/auth'
import { getClientIp, isSameNetwork } from '../utils/ip'
import { enforceRateLimit } from '../utils/rate-limit'
import type { RateLimit } from '../utils/rate-limit'
import { trustAgent } from './agent-auth'
import { describeSecrets, saveSecrets } from './agent-secrets'
import type { SecretInput } from './agent-secrets'
import { logAuditForTeams, resolveTeamIdsFromApiKeyScopes } from './audit'
import { EnvironmentsService } from './environments'

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const DEVICE_AUTH_TTL_SECONDS = 15 * 60
const POLL_INTERVAL_SECONDS = 5
const CLI_TOKEN_EXPIRES_SECONDS = 90 * 24 * 60 * 60
/** Longer than a login: whoever approves may be away from the agent, and the agent collects the key on its next run. */
const AGENT_REQUEST_TTL_SECONDS = 60 * 60
const AGENT_KEY_EXPIRES_SECONDS = 24 * 60 * 60
/** Per client IP. The CLI polls every `POLL_INTERVAL_SECONDS`, well under the poll limit. */
const DEVICE_START_LIMIT: RateLimit = { max: 10, windowMs: 60 * 1000 }
const DEVICE_POLL_LIMIT: RateLimit = { max: 120, windowMs: 60 * 1000 }

export const CLI_DEVICE_AUTH = {
  ttlSeconds: DEVICE_AUTH_TTL_SECONDS,
  pollIntervalSeconds: POLL_INTERVAL_SECONDS,
} as const

export type DeviceAuthStartResult = {
  device_code: string
  user_code: string
  verification_uri: string
  expires_in: number
  interval: number
  /** For an agent's request: the number to show next to the link. */
  number?: number
}

export type AgentRequestInput = Pick<CliAgentRequest, 'name' | 'team' | 'project' | 'environment' | 'secrets'> & {
  /** The platform's identity token, on platforms that issue one. */
  token?: string
}

type AgentApproval = { number: number, always: boolean, secrets: SecretInput[] }

function base32Encode(buf: Buffer): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      bits -= 5
      out += CROCKFORD[(value >>> bits) & 31]
    }
  }
  if (bits > 0) out += CROCKFORD[(value << (5 - bits)) & 31]
  return out
}

function hashDeviceCode(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

function generateUserCode(): string {
  const raw = base32Encode(randomBytes(5)).slice(0, 8)
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`
}

function generateDeviceCode(): string {
  return base32Encode(randomBytes(32))
}

function normalizeUserCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '')
}

/**
 * Expires pending requests past their deadline, and drops the plaintext token of approved
 * requests the CLI never collected: the token row stays, only this copy of its value goes.
 */
async function expireStaleRequests(): Promise<void> {
  const now = new Date()
  await db.update(cliDeviceAuth)
    .set({ status: 'expired', ip: null })
    .where(and(
      eq(cliDeviceAuth.status, 'pending'),
      lt(cliDeviceAuth.expiresAt, now),
    ))
  await db.update(cliDeviceAuth)
    .set({ accessToken: null })
    .where(and(
      eq(cliDeviceAuth.status, 'approved'),
      isNotNull(cliDeviceAuth.accessToken),
      lt(cliDeviceAuth.expiresAt, now),
    ))
}

function findByDeviceCode(deviceCode: string) {
  const hash = hashDeviceCode(deviceCode)
  return db.query.cliDeviceAuth.findFirst({
    where: eq(cliDeviceAuth.deviceCodeHash, hash),
  })
}

function findByUserCode(userCode: string) {
  const normalized = normalizeUserCode(userCode)
  return db.query.cliDeviceAuth.findFirst({
    where: eq(cliDeviceAuth.userCode, normalized),
  })
}

function assertNotExpired(row: { expiresAt: Date, status: string }) {
  if (row.status === 'expired' || row.expiresAt.getTime() < Date.now()) {
    throw createError({ statusCode: 400, statusMessage: 'Device authorization expired' })
  }
}

/** The approver's own secrets the agent's current key reads. A new key replaces it, so they would be lost otherwise. */
async function getCurrentPersonalSecrets(event: H3Event): Promise<ApiKeyScopes['personalSecrets']> {
  const key = getRequestHeader(event, 'authorization')?.match(/^bearer (.+)$/i)?.[1]
  const current = key && await authenticateApiKey(key.trim(), event).catch(() => undefined)
  const personal = current ? current.apiKey.scopes.personalSecrets : undefined
  // A person's own login reads all of theirs, which is never for an agent.
  return personal?.names && personal
}

async function createAgentRequest(event: H3Event, { token, ...input }: AgentRequestInput): Promise<CliAgentRequest> {
  const verified = token ? await verifyAgentToken(token, getAppOrigin(event)) : null
  const choices = new Set<number>()
  while (choices.size < 3) choices.add(randomInt(10, 100))
  const numbers = [...choices]
  return {
    ...input,
    name: verified?.label ?? input.name,
    identity: verified?.identity ?? null,
    run: verified?.run ?? null,
    number: numbers[randomInt(numbers.length)]!,
    choices: numbers,
    personalSecrets: await getCurrentPersonalSecrets(event),
  }
}

export async function startDeviceAuth(
  event: H3Event,
  clientMeta?: CliDeviceClientMeta,
  agent?: AgentRequestInput,
): Promise<DeviceAuthStartResult> {
  const ip = getClientIp(event)
  await enforceRateLimit(`device-start:ip:${ip ?? 'unknown'}`, DEVICE_START_LIMIT, 'Too many device login attempts.')

  await expireStaleRequests()

  const agentRequest = agent && await createAgentRequest(event, agent)
  const ttlSeconds = agent ? AGENT_REQUEST_TTL_SECONDS : DEVICE_AUTH_TTL_SECONDS

  const origin = getAppOrigin(event)
  let userCode = generateUserCode()
  let deviceCode = generateDeviceCode()
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000)

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await db.insert(cliDeviceAuth).values({
        deviceCodeHash: hashDeviceCode(deviceCode),
        userCode,
        clientMeta: clientMeta ?? {},
        agentRequest,
        ip,
        expiresAt,
      })
      break
    } catch {
      userCode = generateUserCode()
      deviceCode = generateDeviceCode()
      if (attempt === 4) {
        throw createError({ statusCode: 500, statusMessage: 'Failed to start device authorization' })
      }
    }
  }

  const verificationUri = `${origin}/cli/authorize?user_code=${encodeURIComponent(userCode)}`

  return {
    device_code: deviceCode,
    user_code: userCode,
    verification_uri: verificationUri,
    expires_in: ttlSeconds,
    interval: POLL_INTERVAL_SECONDS,
    number: agentRequest?.number,
  }
}

/** The agent's request without its number, which only the agent may show. */
function describeAgentRequest(request: CliAgentRequest) {
  const { name, identity, team, project, environment, choices } = request
  return { name, identity, team, project, environment, choices }
}

/**
 * The request behind `userCode`. `sameNetwork` says whether `viewerIp` shares the CLI's network;
 * when it doesn't, the approve page asks for the code from the terminal instead of trusting the link.
 */
export async function getDeviceAuthStatus(userCode: string, viewerIp?: string | null) {
  await expireStaleRequests()
  const row = await findByUserCode(userCode)
  if (!row) {
    throw createError({ statusCode: 404, statusMessage: 'Authorization request not found' })
  }
  if (row.expiresAt.getTime() < Date.now() && row.status === 'pending') {
    await db.update(cliDeviceAuth).set({ status: 'expired', ip: null }).where(eq(cliDeviceAuth.id, row.id))
    throw createError({ statusCode: 400, statusMessage: 'Device authorization expired' })
  }
  return {
    status: row.status,
    clientMeta: row.clientMeta ?? {},
    agent: row.agentRequest && describeAgentRequest(row.agentRequest),
    expiresAt: row.expiresAt,
    sameNetwork: !!row.ip && !!viewerIp && isSameNetwork(row.ip, viewerIp),
  }
}

function cliTokenName(clientMeta?: CliDeviceClientMeta | null): string {
  const host = clientMeta?.hostname?.trim()
  const name = host ? `CLI — ${host}` : 'CLI'
  return name.slice(0, 25)
}

async function findPendingRequest(userCode: string) {
  await expireStaleRequests()
  const row = await findByUserCode(userCode)
  if (!row || row.status !== 'pending') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid or expired authorization request' })
  }
  assertNotExpired(row)
  return row
}

type GrantedKey = {
  name: string
  scopes: ApiKeyScopes
  expiresInSeconds: number
  source: string
  /** Removing this trusted agent also revokes the key. */
  trustedAgentId?: number
  agentRun?: string | null
}

/** Creates the API key and leaves it for the CLI to collect with its device code. */
async function approveRequest(event: H3Event, user: User, row: typeof cliDeviceAuth.$inferSelect, grant: GrantedKey) {
  const { name, scopes, expiresInSeconds, source, trustedAgentId, agentRun } = grant
  const { key, start, hashedKey } = await generateApiKey()

  const [created] = await db.insert(schema.apiKeys)
    .values({
      key: hashedKey,
      start,
      name,
      referenceId: user.id,
      scopes,
      allowedCidrs: [],
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      trustedAgentId,
      agentRun,
    })
    .returning()

  if (!created) throw createError({ statusCode: 500, statusMessage: 'Failed to create CLI token' })

  // Admins read the audit log, and the names of someone's own secrets are only for them.
  const { personalSecrets: _personalSecrets, ...loggedScopes } = created.scopes
  const teamIds = await resolveTeamIdsFromApiKeyScopes(created.scopes, user.id)
  await logAuditForTeams(event, teamIds, {
    action: 'token.create',
    resourceType: 'token',
    resourceId: created.id,
    metadata: {
      name: created.name,
      prefix: created.start,
      expiresAt: created.expiresAt,
      scopes: loggedScopes,
      source,
    },
  })

  await db.update(cliDeviceAuth)
    .set({
      status: 'approved',
      userId: user.id,
      apiKeyId: created.id,
      accessToken: key,
      ip: null,
      // The agent comes back for the key on its next run, which can be after the request would have expired.
      ...(row.agentRequest && { expiresAt: new Date(Date.now() + AGENT_REQUEST_TTL_SECONDS * 1000) }),
    })
    .where(eq(cliDeviceAuth.id, row.id))

  if (!user.cliInstalled) {
    await db.update(schema.users)
      .set({ cliInstalled: true })
      .where(eq(schema.users.id, user.id))
  }

  return { approved: true }
}

export async function approveDeviceAuth(event: H3Event, user: User, userCode: string, scopes: ApiKeyScopes) {
  const row = await findPendingRequest(userCode)
  // An agent's request is approved with its number, in `allowAgent`.
  if (row.agentRequest) throw createError({ statusCode: 400, statusMessage: 'Pick the number the agent shows' })

  return approveRequest(event, user, row, {
    name: cliTokenName(row.clientMeta),
    // Only this login: a key made by hand often ends up in CI, where nobody's own secrets belong.
    scopes: { ...scopes, personalSecrets: { userId: user.id } },
    expiresInSeconds: CLI_TOKEN_EXPIRES_SECONDS,
    source: 'cli-device-flow',
  })
}

async function findAgentRequest(userCode: string) {
  const row = await findPendingRequest(userCode)
  if (!row.agentRequest) throw createError({ statusCode: 400, statusMessage: 'Invalid or expired authorization request' })
  return { row, agent: row.agentRequest }
}

/** The project and environment an agent asks for. Throws unless the approver is in the team. */
async function requireAgentTarget(event: H3Event, agent: CliAgentRequest) {
  const { user, team, member } = await requireUserTeam(event, agent.team)
  const project = await db.query.projects.findFirst({
    where: and(eq(schema.projects.teamId, team.id), sql`lower(${schema.projects.name}) = lower(${agent.project})`),
    columns: { id: true, name: true, syncPolicy: true },
  })
  if (!project) throw createError({ statusCode: 404, statusMessage: `${team.name} has no project named ${agent.project}` })
  const environment = await new EnvironmentsService().getEnvironment(agent.environment, team.id)
  const isAdmin = member.role !== TeamRole.MEMBER
  return { user, team, project, environment, isAdmin, canApprove: isAdmin || !environment.isProduction }
}

/** The approver's own secrets the agent keeps. Another member's approval drops them. */
function keptNames({ personalSecrets }: CliAgentRequest, user: Pick<User, 'id'>): string[] {
  return personalSecrets?.userId === user.id ? personalSecrets.names ?? [] : []
}

/** What only a member of the agent's team may see of its request: the names its app needs, and what the project holds. */
export async function getRequestedSecrets(event: H3Event, userCode: string) {
  const { agent } = await findAgentRequest(userCode)
  const target = await requireAgentTarget(event, agent)
  const trusted = agent.identity && await db.query.trustedAgents.findFirst({
    where: and(eq(schema.trustedAgents.projectId, target.project.id), eq(schema.trustedAgents.identity, agent.identity)),
    columns: { id: true },
  })
  return {
    canApprove: target.canApprove,
    production: target.environment.isProduction,
    trusted: !!trusted,
    kept: keptNames(agent, target.user),
    ...await describeSecrets(target, agent.secrets),
  }
}

/**
 * Lets an agent read the environment it asked for, when `number` is the one it shows. In production, that needs a team admin.
 * `always` also trusts the agent's verified identity, so its next sessions don't ask. That needs a team admin.
 * `secrets` are the missing ones the approver filled in, saved before the agent gets its key.
 */
export async function allowAgent(event: H3Event, userCode: string, { number, always, secrets }: AgentApproval) {
  const { row, agent } = await findAgentRequest(userCode)

  // One attempt: someone sent a stranger's link must not get to try the other numbers.
  if (number !== agent.number) {
    await denyDeviceAuth(userCode)
    throw createError({ statusCode: 403, statusMessage: 'This is not the number the agent shows, so the request was refused', data: { refused: true } })
  }
  if (always && !agent.identity) throw createError({ statusCode: 400, statusMessage: 'This agent has no verified identity to trust' })

  const target = await requireAgentTarget(event, agent)
  const { user, team, project, environment, isAdmin, canApprove } = target
  if (!canApprove) throw createError({ statusCode: 403, statusMessage: `Only a team admin can let an agent read ${environment.name}` })
  if (always && !isAdmin) throw createError({ statusCode: 403, statusMessage: 'Only a team admin can trust an agent' })
  const names = [...new Set([...keptNames(agent, user), ...await saveSecrets(event, target, agent.secrets, secrets)])]

  const trusted = always
    ? await trustAgent(event, { identity: agent.identity!, team, project, environments: [environment], user })
    : undefined

  return approveRequest(event, user, row, {
    name: agent.name.slice(0, 25),
    scopes: {
      permissions: ['read'],
      teamIds: [team.id],
      projectIds: [project.id],
      environmentIds: [environment.id],
      ...(names.length && { personalSecrets: { userId: user.id, names } }),
    },
    expiresInSeconds: AGENT_KEY_EXPIRES_SECONDS,
    source: 'agent-approval',
    trustedAgentId: trusted?.id,
    agentRun: agent.run,
  })
}

export async function denyDeviceAuth(userCode: string) {
  const row = await findPendingRequest(userCode)

  await db.update(cliDeviceAuth)
    .set({ status: 'denied', ip: null })
    .where(eq(cliDeviceAuth.id, row.id))

  return { denied: true }
}

export async function pollDeviceAuthToken(event: H3Event, deviceCode: string) {
  const ip = getClientIp(event)
  await enforceRateLimit(`device-poll:ip:${ip ?? 'unknown'}`, DEVICE_POLL_LIMIT, 'Too many polling attempts.')

  await expireStaleRequests()

  const row = await findByDeviceCode(deviceCode)
  if (!row) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid device code' })
  }

  if (row.expiresAt.getTime() < Date.now() && row.status === 'pending') {
    await db.update(cliDeviceAuth).set({ status: 'expired', ip: null }).where(eq(cliDeviceAuth.id, row.id))
    throw createError({ statusCode: 400, statusMessage: 'Device authorization expired' })
  }

  if (row.status === 'denied') {
    throw createError({ statusCode: 403, statusMessage: 'Device authorization denied' })
  }

  if (row.status === 'expired') {
    throw createError({ statusCode: 400, statusMessage: 'Device authorization expired' })
  }

  if (row.status === 'pending') {
    return { status: 'pending' as const }
  }

  if (row.status === 'approved' && row.accessToken) {
    const { accessToken } = row
    const apiKey = row.apiKeyId
      ? await db.query.apiKeys.findFirst({ where: eq(schema.apiKeys.id, row.apiKeyId), columns: { expiresAt: true } })
      : undefined
    await db.update(cliDeviceAuth)
      .set({ accessToken: null })
      .where(eq(cliDeviceAuth.id, row.id))

    return {
      status: 'approved' as const,
      access_token: accessToken,
      expires_at: apiKey?.expiresAt?.toISOString(),
    }
  }

  throw createError({ statusCode: 400, statusMessage: 'Device authorization already consumed' })
}

export function verifyDeviceCodeHash(storedHash: string, deviceCode: string): boolean {
  const hash = hashDeviceCode(deviceCode)
  if (storedHash.length !== hash.length) return false
  try {
    return timingSafeEqual(Buffer.from(storedHash, 'hex'), Buffer.from(hash, 'hex'))
  } catch {
    return safeEqualHex(storedHash, hash)
  }
}
