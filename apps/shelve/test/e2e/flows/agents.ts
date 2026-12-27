import { url, fetch } from '@nuxt/test-utils/e2e'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { test, expect } from 'vitest'
import type { ApiKey, AuditLogResponse, TeamApiKey, TrustedAgent } from '@types'
import type { E2EContext } from '../helpers'
import { E2E_APP_URL, authedFetch, seedUser } from '../helpers'

const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true })

/** The key set `test/e2e/server/agent-keys.ts` serves in place of the platforms' own. */
export const TEST_AGENT_JWKS = JSON.stringify({ keys: [{ ...await exportJWK(publicKey), kid: 'test', alg: 'RS256' }] })

const AMP_SUBJECT = 'workspace:050cfadc:project:2e7412b3'
const AMP_IDENTITY = `amp:${AMP_SUBJECT}`

type TokenOptions = { audience?: string; expiresIn?: string; key?: CryptoKey }

function sign(claims: Record<string, unknown>, { audience = E2E_APP_URL, expiresIn = '1m', key = privateKey }: TokenOptions = {}) {
  return new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuedAt().setAudience(audience).setExpirationTime(expiresIn).sign(key)
}

const ampToken = (claims: Record<string, unknown> = {}, options?: TokenOptions) =>
  sign({ iss: 'https://ampcode.com/api/workload-identity', sub: AMP_SUBJECT, token_use: 'exchanged', thread_id: 'T-e2e', ...claims }, options)

const cursorToken = (claims: Record<string, unknown> = {}) =>
  sign({ iss: 'https://api.cursor.com', sub: 'user:42', team_id: '7', cloud_agent_id: 'bc-e2e', repo_url: 'github.com/acme/app', repo_urls: ['github.com/acme/app'], ...claims })

const devinToken = (claims: Record<string, unknown> = {}) =>
  sign({ iss: 'https://app.devin.ai', sub: 'org_id:org-1', org_id: 'org-1', devin_id: 'devin-e2e', ...claims })

const githubToken = (claims: Record<string, unknown> = {}) => sign({
  iss: 'https://token.actions.githubusercontent.com',
  sub: 'repo:acme/app:ref:refs/heads/main',
  repository: 'acme/app',
  repository_id: '22',
  repository_owner_id: '11',
  event_name: 'push',
  run_id: '333',
  ...claims,
})

const vercelToken = (claims: Record<string, unknown> = {}) => sign({
  iss: 'https://oidc.vercel.com/acme',
  sub: 'owner:acme:project:app:environment:preview',
  owner_id: 'team_1',
  project_id: 'prj_1',
  environment: 'preview',
  ...claims,
})

export function registerAgentTests(ctx: E2EContext) {
  let ampAgentId: number
  let ampKey: string

  async function login(token: string, project = 'my app') {
    const response = await fetch(url('/api/auth/agent'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, team: ctx.teamSlug, project }),
    })
    return { status: response.status, body: await response.json() }
  }

  const trust = (identity: string, environmentIds = [ctx.environmentIds[0]!]) =>
    ctx.api<{ id: number }>(`/api/teams/${ctx.teamSlug}/agents`, { method: 'POST', body: { identity, projectId: ctx.projectId, environmentIds } })

  const request = (path: string, key: string, method = 'GET') =>
    fetch(url(path), { method, headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : '{}' })

  const variablesPath = (environmentId: number) => `/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables/env/${environmentId}`

  test('an untrusted agent is refused and told its identity', async () => {
    const { status, body } = await login(await ampToken())
    expect(status).toBe(403)
    expect(body.data).toEqual({ identity: AMP_IDENTITY })
    // A project that doesn't exist gets the same answer.
    expect((await login(await ampToken(), 'no such project')).body).toMatchObject({ statusMessage: body.statusMessage, data: body.data })
  })

  test('a trusted agent reads its project and environment, and nothing else', async () => {
    ({ id: ampAgentId } = await trust(AMP_IDENTITY))
    // The CLI sends the project name as shelve.json has it, whatever its case.
    const { status, body } = await login(await ampToken(), 'MY APP')
    expect(status).toBe(200)
    ampKey = body.key
    const lifetime = Date.parse(body.expiresAt) - Date.now()
    expect(lifetime).toBeGreaterThan(55 * 60_000)
    expect(lifetime).toBeLessThanOrEqual(60 * 60_000)

    expect((await request(variablesPath(ctx.environmentIds[0]!), ampKey)).status).toBe(200)
    expect((await request(variablesPath(ctx.environmentIds[1]!), ampKey)).status).toBe(403)
    expect((await request(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`, ampKey, 'POST')).status).toBe(403)
    // An agent, or any API key, can't trust more agents.
    expect((await request(`/api/teams/${ctx.teamSlug}/agents`, ampKey, 'POST')).status).toBe(403)
    expect((await request(`/api/teams/${ctx.teamSlug}/agents`, ctx.cliToken, 'POST')).status).toBe(403)
  })

  test('the audit log names the agent\'s thread, and its keys stay out of the API key lists', async () => {
    const { logs } = await ctx.api<AuditLogResponse>(`/api/teams/${ctx.teamSlug}/audit-logs?action=variables.read&limit=100`)
    expect(logs.some(log => log.actor.label === 'Amp agent · T-e2e')).toBe(true)

    const own = await ctx.api<ApiKey[]>('/api/api-keys')
    const team = await ctx.api<TeamApiKey[]>(`/api/teams/${ctx.teamSlug}/api-keys`)
    expect([...own, ...team].filter(key => key.name === 'Amp agent')).toEqual([])
    const [agent] = await ctx.api<TrustedAgent[]>(`/api/teams/${ctx.teamSlug}/agents`)
    expect(agent).toMatchObject({ identity: AMP_IDENTITY, project: { id: ctx.projectId }, lastUsedAt: expect.any(String) })
  })

  test('tokens that don\'t prove the trusted identity are refused', async () => {
    const { privateKey: otherKey } = await generateKeyPair('RS256')
    const refused = {
      'another server\'s token': await ampToken({}, { audience: 'https://shelve.example' }),
      'expired': await ampToken({}, { expiresIn: '-1m' }),
      'another signing key': await ampToken({}, { key: otherKey }),
      'another issuer': await ampToken({ iss: 'https://attacker.example' }),
      'not a token': 'she_nope',
    }
    for (const [name, token] of Object.entries(refused)) expect((await login(token)).status, name).toBe(401)

    expect((await login(await ampToken({ sub: 'workspace:050cfadc:project:other' }))).status).toBe(403)
    // Both platforms are signed with the same key here, so this checks that an identity is tied to its platform.
    expect((await login(await cursorToken({ sub: AMP_SUBJECT }))).status).toBe(403)
    expect((await login(await ampToken({ token_use: 'request' }))).status).toBe(403)
  })

  test('a Cursor agent is trusted for one repository only', async () => {
    await trust('cursor:team:7:repo:github.com/acme/app')

    expect((await login(await cursorToken())).status).toBe(200)
    expect((await login(await cursorToken({ team_id: '8' }))).status).toBe(403)
    expect((await login(await cursorToken({ repo_urls: ['github.com/acme/other'] }))).status).toBe(403)
    // `repo_url` still names the trusted repository, but the agent also works on another one, or may do.
    expect((await login(await cursorToken({ repo_urls: ['github.com/acme/app', 'github.com/acme/other'] }))).status).toBe(403)
    expect((await login(await cursorToken({ repo_urls: undefined }))).status).toBe(403)
  })

  test('a Devin agent is trusted for its organization', async () => {
    await trust('devin:org:org-1')
    expect((await login(await devinToken())).status).toBe(200)
    expect((await login(await devinToken({ org_id: 'org-2' }))).status).toBe(403)
    expect((await login(await devinToken({ org_id: undefined }))).status).toBe(403)
  })

  test('a GitHub Actions job is trusted for its repository, and apart for each GitHub environment', async () => {
    await trust('github:owner:11:repo:22')
    expect((await login(await githubToken())).status).toBe(200)
    // The name can move to another repository. The IDs can't.
    expect((await login(await githubToken({ repository_id: '23' }))).status).toBe(403)
    expect((await login(await githubToken({ repository_owner_id: '12' }))).status).toBe(403)
    expect((await login(await githubToken({ event_name: 'pull_request_target' }))).status).toBe(403)

    const inEnvironment = await githubToken({ environment: 'Prod:EU west' })
    const refused = await login(inEnvironment)
    expect(refused).toMatchObject({ status: 403, body: { data: { identity: 'github:owner:11:repo:22:environment:prod%3Aeu%20west' } } })
    await trust(refused.body.data.identity)
    expect((await login(inEnvironment)).status).toBe(200)
  })

  test('a Vercel project is trusted for one environment', async () => {
    await trust('vercel:owner:team_1:project:prj_1:environment:preview')
    expect((await login(await vercelToken())).status).toBe(200)
    // Renaming the team changes the issuer, not the identity.
    expect((await login(await vercelToken({ iss: 'https://oidc.vercel.com/acme-inc' }))).status).toBe(200)
    expect((await login(await vercelToken({ environment: 'production' }))).status).toBe(403)
    expect((await login(await vercelToken({ owner_id: 'team_2' }))).status).toBe(403)
    // A custom environment can take any slug, so only its ID counts.
    expect((await login(await vercelToken({ custom_environment_id: 'env_1' }))).body.data)
      .toEqual({ identity: 'vercel:owner:team_1:project:prj_1:environment:env_1' })
    for (const iss of ['https://oidc.vercel.com.attacker.example/acme', 'https://oidc.vercel.com/acme/x', 'https://oidcxvercel.com/acme'])
      expect((await login(await vercelToken({ iss }))).status, iss).toBe(401)
  })

  test('only a valid identity and the team\'s own environments can be trusted', async () => {
    await expect(trust('amp:workspace:050cfadc')).rejects.toMatchObject({ statusCode: 400 })
    await expect(trust('github:repo:acme/app')).rejects.toMatchObject({ statusCode: 400 })
    await expect(trust('amp:user:u1:project:p1', [999_999])).rejects.toMatchObject({ statusCode: 404 })
    await expect(trust(AMP_IDENTITY)).rejects.toMatchObject({ statusCode: 409 })

    const outsider = authedFetch((await seedUser({ username: 'e2e-outsider', email: 'e2e-outsider@shelve.cloud' })).cookie)
    await expect(outsider(`/api/teams/${ctx.teamSlug}/agents`)).rejects.toMatchObject({ statusCode: 403 })
    await expect(outsider(`/api/teams/${ctx.teamSlug}/agents/${ampAgentId}`, { method: 'DELETE' })).rejects.toMatchObject({ statusCode: 403 })
  })

  test('removing an agent revokes the keys it holds', async () => {
    await ctx.api(`/api/teams/${ctx.teamSlug}/agents/${ampAgentId}`, { method: 'DELETE' })
    expect((await request(variablesPath(ctx.environmentIds[0]!), ampKey)).status).toBe(401)
    expect((await login(await ampToken())).status).toBe(403)
  })

  test('approving a CLI login grants the access that was picked', async () => {
    const device = await (await fetch(url('/api/auth/device'), { method: 'POST' })).json()
    const approve = (body: Record<string, unknown>) => ctx.api('/api/auth/device/approve', { method: 'POST', body: { user_code: device.user_code, ...body } })

    await expect(approve({})).rejects.toMatchObject({ statusCode: 400 })
    await approve({ scopes: { permissions: ['read'], projectIds: [ctx.projectId], environmentIds: [ctx.environmentIds[0]] } })
    const { access_token: key } = await (await fetch(url('/api/auth/device/token'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_code: device.device_code }),
    })).json()

    expect((await request(variablesPath(ctx.environmentIds[0]!), key)).status).toBe(200)
    expect((await request(variablesPath(ctx.environmentIds[1]!), key)).status).toBe(403)
    expect((await request(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`, key, 'POST')).status).toBe(403)
  })
}
