import { url, fetch } from '@nuxt/test-utils/e2e'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { describe, test, expect } from 'vitest'
import type { ApiKey, AuditLogResponse, Environment, TeamApiKey, TrustedAgent } from '@types'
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

  async function ask(agent: Record<string, unknown> = {}, currentKey?: string) {
    const response = await fetch(url('/api/auth/device'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(currentKey && { Authorization: `Bearer ${currentKey}` }) },
      body: JSON.stringify({ agent: { name: 'Claude Code', team: ctx.teamSlug, project: 'MY APP', environment: environmentName, ...agent } }),
    })
    return { status: response.status, body: await response.json() }
  }

  const allow = (userCode: string, number: number, always = false, api = ctx.api) =>
    api('/api/auth/device/allow', { method: 'POST', body: { user_code: userCode, number, always } })

  async function collect(deviceCode: string) {
    const response = await fetch(url('/api/auth/device/token'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_code: deviceCode }),
    })
    return { status: response.status, body: await response.json() }
  }

  const readWith = (key: string, environment: number) => request(variablesPath(ctx.environmentIds[environment]!), key)

  let environmentName: string

  test('an agent gets the environment it asked for once someone picks its number', async () => {
    const environments = await ctx.api<Environment[]>(`/api/teams/${ctx.teamSlug}/environments`)
    environmentName = environments.find(({ id }) => id === ctx.environmentIds[0])!.name
    const { body: asked } = await ask()

    const shown = await (await fetch(url(`/api/auth/device?user_code=${asked.user_code}`))).json()
    expect(shown.agent).toEqual({
      name: 'Claude Code', identity: null, team: ctx.teamSlug, project: 'MY APP', environment: environmentName, choices: expect.any(Array),
    })
    expect(new Set(shown.agent.choices).size).toBe(3)
    expect(shown.agent.choices).toContain(asked.number)

    // The page for a person's own login can't approve it with other scopes, and without the number.
    await expect(ctx.api('/api/auth/device/approve', { method: 'POST', body: { user_code: asked.user_code, scopes: { permissions: ['read', 'write'] } } }))
      .rejects.toMatchObject({ statusCode: 400 })
    await expect(allow(asked.user_code, asked.number, true)).rejects.toMatchObject({ statusCode: 400 })
    expect((await collect(asked.device_code)).body).toEqual({ status: 'pending' })

    await allow(asked.user_code, asked.number)
    const { body: { access_token: key, expires_at: expiresAt } } = await collect(asked.device_code)
    const hours = (Date.parse(expiresAt) - Date.now()) / 3_600_000
    expect(hours).toBeGreaterThan(23)
    expect(hours).toBeLessThanOrEqual(24)
    expect((await readWith(key, 0)).status).toBe(200)
    expect((await readWith(key, 1)).status).toBe(403)
    expect((await request(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`, key, 'POST')).status).toBe(403)
  })

  test('a wrong number refuses the request for good', async () => {
    const { body: asked } = await ask()
    const shown = await (await fetch(url(`/api/auth/device?user_code=${asked.user_code}`))).json()
    const wrong = shown.agent.choices.find((choice: number) => choice !== asked.number)
    await expect(allow(asked.user_code, wrong)).rejects.toMatchObject({ statusCode: 403 })
    await expect(allow(asked.user_code, asked.number)).rejects.toMatchObject({ statusCode: 400 })
    expect((await collect(asked.device_code)).status).toBe(403)
  })

  test('only a member of the team can let an agent in, and only with a session', async () => {
    const { body: asked } = await ask()
    const outsider = authedFetch((await seedUser({ username: 'e2e-stranger', email: 'e2e-stranger@shelve.cloud' })).cookie)
    await expect(allow(asked.user_code, asked.number, false, outsider)).rejects.toMatchObject({ statusCode: 403 })
    const withKey = await fetch(url('/api/auth/device/allow'), {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${ctx.cliToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_code: asked.user_code, number: asked.number }),
    })
    expect(withKey.status).toBe(401)
    expect((await collect(asked.device_code)).body).toEqual({ status: 'pending' })
  })

  test('a verified agent can be trusted from its link, so its next session does not ask', async () => {
    const token = await ampToken({ sub: 'user:u9:project:p9' })
    expect((await ask({ token: 'she_nope' })).status).toBe(401)

    const once = (await ask({ token })).body
    const shown = await (await fetch(url(`/api/auth/device?user_code=${once.user_code}`))).json()
    // The platform's name replaces the one the agent gave.
    expect(shown.agent).toMatchObject({ name: 'Amp agent', identity: 'amp:user:u9:project:p9' })
    await allow(once.user_code, once.number)
    expect((await login(token)).status).toBe(403)

    const always = (await ask({ token })).body
    await allow(always.user_code, always.number, true)
    const { body: { access_token: key } } = await collect(always.device_code)
    expect((await login(token)).status).toBe(200)

    const agents = await ctx.api<TrustedAgent[]>(`/api/teams/${ctx.teamSlug}/agents`)
    const agent = agents.find(({ identity }) => identity === 'amp:user:u9:project:p9')!
    expect(agent.environmentIds).toEqual([ctx.environmentIds[0]])
    expect((await readWith(key, 0)).status).toBe(200)
    await ctx.api(`/api/teams/${ctx.teamSlug}/agents/${agent.id}`, { method: 'DELETE' })
    expect((await readWith(key, 0)).status).toBe(401)
  })

  test('only an admin can let an agent into an environment marked as production', async () => {
    const mate = await joinTeam('e2e-mate')
    const { body: asked } = await ask({ environment: 'production', secrets: ['FROM_MEMBER'] })
    const canApprove = async (api = ctx.api) => (await api<{ canApprove: boolean }>(`/api/auth/device/secrets?user_code=${asked.user_code}`)).canApprove
    expect([await canApprove(mate.api), await canApprove()]).toEqual([false, true])

    await expect(mate.api('/api/auth/device/allow', {
      method: 'POST', body: { user_code: asked.user_code, number: asked.number, secrets: [{ key: 'FROM_MEMBER', value: 'x' }] },
    })).rejects.toMatchObject({ statusCode: 403 })
    // Nothing was saved, and the member can still send the link to an admin.
    const production = (await ctx.api<Environment[]>(`/api/teams/${ctx.teamSlug}/environments`)).find(({ name }) => name === 'production')!.id
    expect(await ctx.api<unknown[]>(variablesPath(production))).not.toContainEqual(expect.objectContaining({ key: 'FROM_MEMBER' }))
    expect((await collect(asked.device_code)).body).toEqual({ status: 'pending' })
    await allow(asked.user_code, asked.number)
    const { body: { access_token: key } } = await collect(asked.device_code)
    expect((await request(variablesPath(production), key)).status).toBe(200)

    const { body: elsewhere } = await ask()
    await allow(elsewhere.user_code, elsewhere.number, false, mate.api)
    expect((await collect(elsewhere.device_code)).status).toBe(200)
  })

  describe('the missing secrets of an agent\'s request', () => {
    let shopId: number
    const needs = (userCode: string, api = ctx.api) => api<{ writable: boolean, trusted: boolean, secrets: unknown[] }>(`/api/auth/device/secrets?user_code=${userCode}`)
    const fill = (asked: { user_code: string, number: number }, secrets: Record<string, unknown>[], api = ctx.api) =>
      api('/api/auth/device/allow', { method: 'POST', body: { user_code: asked.user_code, number: asked.number, secrets } })
    const save = (projectId: number, environmentId: number, key: string, value: string) =>
      ctx.api(`/api/teams/${ctx.teamSlug}/projects/${projectId}/variables`, { method: 'POST', body: { environmentIds: [environmentId], variables: [{ key, value }] } })
    const stored = async (key: string) =>
      (await ctx.api<{ key: string, value: string }[]>(variablesPath(ctx.environmentIds[0]!))).find(variable => variable.key === key)?.value

    test('the page lists them without values, for members only', async () => {
      ({ id: shopId } = await ctx.api<{ id: number }>(`/api/teams/${ctx.teamSlug}/projects`, { method: 'POST', body: { name: 'Shop' } }))
      await save(ctx.projectId, ctx.environmentIds[0]!, 'HAS_IT', 'here')
      await save(shopId, ctx.environmentIds[0]!, 'SHARED_KEY', 'shop-value')
      // Another environment's value is never offered.
      await save(shopId, ctx.environmentIds[1]!, 'OTHER_ENV_KEY', 'elsewhere')

      const { body: asked } = await ask({ secrets: ['HAS_IT', 'SHARED_KEY', 'OTHER_ENV_KEY'] })
      expect(await needs(asked.user_code)).toEqual({
        canApprove: true,
        production: false,
        writable: true,
        personal: true,
        kept: [],
        trusted: false,
        secrets: [
          { key: 'HAS_IT', exists: true, sources: [] },
          { key: 'SHARED_KEY', exists: false, sources: [{ projectId: shopId, projectName: 'Shop' }] },
          { key: 'OTHER_ENV_KEY', exists: false, sources: [] },
        ],
      })
      expect((await fetch(url(`/api/auth/device/secrets?user_code=${asked.user_code}`))).status).toBe(401)
      const outsider = authedFetch((await seedUser({ username: 'e2e-stranger', email: 'e2e-stranger@shelve.cloud' })).cookie)
      await expect(needs(asked.user_code, outsider)).rejects.toMatchObject({ statusCode: 403 })
    })

    test('typed and reused values are saved for that environment only, and the agent reads them', async () => {
      const { body: asked } = await ask({ secrets: ['TYPED_KEY', 'SHARED_KEY', 'LEFT_EMPTY'] })
      await fill(asked, [{ key: 'TYPED_KEY', value: 'typed' }, { key: 'SHARED_KEY', fromProjectId: shopId }])

      const { body: { access_token: key } } = await collect(asked.device_code)
      const read = await (await readWith(key, 0)).json() as { key: string, value: string }[]
      const values = Object.fromEntries(read.map(variable => [variable.key, variable.value]))
      expect(values).toMatchObject({ TYPED_KEY: 'typed', SHARED_KEY: 'shop-value' })
      expect(values).not.toHaveProperty('LEFT_EMPTY')
      const elsewhere = await ctx.api<{ key: string }[]>(variablesPath(ctx.environmentIds[1]!))
      expect(elsewhere.map(variable => variable.key)).not.toContain('SHARED_KEY')

      const { logs } = await ctx.api<AuditLogResponse>(`/api/teams/${ctx.teamSlug}/audit-logs?action=variables.create&limit=100`)
      const entry = logs.find(({ metadata }) => metadata?.source === 'agent-approval')
      expect(entry?.metadata).toMatchObject({ keys: ['TYPED_KEY', 'SHARED_KEY'], reusedFrom: { SHARED_KEY: 'Shop' } })
      expect(JSON.stringify(entry)).not.toContain('shop-value')
    })

    test('nothing is saved with a wrong number, an existing value, or a name the agent didn\'t ask for', async () => {
      const { body: asked } = await ask({ secrets: ['HAS_IT', 'NEW_KEY', 'OTHER_ENV_KEY'] })
      const newKey = { key: 'NEW_KEY', value: 'new' }
      await expect(fill(asked, [newKey, { key: 'HAS_IT', value: 'replaced' }])).rejects.toMatchObject({ statusCode: 409 })
      await expect(fill(asked, [newKey, { key: 'NOT_ASKED', value: 'x' }])).rejects.toMatchObject({ statusCode: 400 })
      await expect(fill(asked, [newKey, newKey])).rejects.toMatchObject({ statusCode: 400 })
      await expect(fill(asked, [newKey, { key: 'OTHER_ENV_KEY', fromProjectId: shopId }])).rejects.toMatchObject({ statusCode: 404 })
      const outsider = authedFetch((await seedUser({ username: 'e2e-stranger', email: 'e2e-stranger@shelve.cloud' })).cookie)
      await expect(fill(asked, [newKey], outsider)).rejects.toMatchObject({ statusCode: 403 })
      // The request survives those mistakes, unlike a wrong number.
      expect((await collect(asked.device_code)).body).toEqual({ status: 'pending' })
      await expect(fill({ ...asked, number: 1 }, [newKey])).rejects.toMatchObject({ statusCode: 403 })

      expect(await stored('HAS_IT')).toBe('here')
      expect(await stored('NEW_KEY')).toBeUndefined()
    })

    test('another team\'s secrets are neither offered nor reusable', async () => {
      const stranger = authedFetch((await seedUser({ username: 'e2e-stranger', email: 'e2e-stranger@shelve.cloud' })).cookie)
      const { slug } = await stranger<{ slug: string }>('/api/teams', { method: 'POST', body: { name: 'Stranger team' } })
      const { id: projectId } = await stranger<{ id: number }>(`/api/teams/${slug}/projects`, { method: 'POST', body: { name: 'Theirs' } })
      const [environment] = (await stranger<Environment[]>(`/api/teams/${slug}/environments`)).filter(({ name }) => name === environmentName)
      await stranger(`/api/teams/${slug}/projects/${projectId}/variables`, {
        method: 'POST', body: { environmentIds: [environment!.id], variables: [{ key: 'THEIR_KEY', value: 'theirs' }] },
      })

      const { body: asked } = await ask({ secrets: ['THEIR_KEY'] })
      expect((await needs(asked.user_code)).secrets).toEqual([{ key: 'THEIR_KEY', exists: false, sources: [] }])
      await expect(fill(asked, [{ key: 'THEIR_KEY', fromProjectId: projectId }])).rejects.toMatchObject({ statusCode: 404 })
    })

    test('a protected environment takes no secrets, but the agent can still be let in', async () => {
      const { id: projectId } = await ctx.api<{ id: number }>(`/api/teams/${ctx.teamSlug}/projects`, {
        method: 'POST', body: { name: 'Locked' },
      })
      await ctx.api(`/api/teams/${ctx.teamSlug}/projects/${projectId}`, {
        method: 'PUT', body: { name: 'Locked', syncPolicy: { protectedEnvironments: [environmentName] } },
      })
      const { body: asked } = await ask({ project: 'locked', secrets: ['NEW_KEY'] })
      expect(await needs(asked.user_code)).toMatchObject({ writable: false })
      await expect(fill(asked, [{ key: 'NEW_KEY', value: 'new' }])).rejects.toMatchObject({ statusCode: 403 })
      await fill(asked, [])
      expect((await collect(asked.device_code)).status).toBe(200)
    })

    test('a missing secret can be the approver\'s own or the team\'s, and later approvals keep it', async () => {
      const names = ['OWN_TYPED', 'OWN_SAVED', 'TEAM_TYPED', 'TEAM_SAVED']
      await ctx.api('/api/user/secrets', { method: 'POST', body: { key: 'OWN_SAVED', value: 'mine' } })
      await ctx.api(`/api/teams/${ctx.teamSlug}/secrets`, {
        method: 'POST', body: { key: 'TEAM_SAVED', projectIds: [shopId], values: [{ environmentId: ctx.environmentIds[0], value: 'ours' }] },
      })
      const { body: asked } = await ask({ secrets: [...names, 'OWN_UNPICKED'] })
      await ctx.api('/api/user/secrets', { method: 'POST', body: { key: 'OWN_UNPICKED', value: 'private' } })
      expect((await needs(asked.user_code)).secrets).toEqual([
        { key: 'OWN_TYPED', exists: false, sources: [] },
        { key: 'OWN_SAVED', exists: false, sources: [{ from: 'you' }] },
        { key: 'TEAM_TYPED', exists: false, sources: [] },
        { key: 'TEAM_SAVED', exists: false, sources: [{ from: 'team' }] },
        { key: 'OWN_UNPICKED', exists: false, sources: [{ from: 'you' }] },
      ])
      await fill(asked, [
        { key: 'OWN_TYPED', value: 'typed-mine', for: 'you' },
        { key: 'OWN_SAVED', from: 'you' },
        { key: 'TEAM_TYPED', value: 'typed-ours', for: 'team' },
        { key: 'TEAM_SAVED', from: 'team' },
      ])
      const { body: { access_token: key } } = await collect(asked.device_code)
      // Admins read the audit log, and a teammate's own secrets are none of their business.
      const { logs } = await ctx.api<AuditLogResponse>(`/api/teams/${ctx.teamSlug}/audit-logs?action=token.create&limit=100`)
      expect(logs[0]?.metadata).toMatchObject({ source: 'agent-approval', scopes: { environmentIds: [ctx.environmentIds[0]] } })
      expect(JSON.stringify(logs)).not.toContain('OWN_')
      const expected = { OWN_TYPED: 'typed-mine', OWN_SAVED: 'mine', TEAM_TYPED: 'typed-ours', TEAM_SAVED: 'ours' }
      const shared = await sharedWith(key)
      expect(shared).toMatchObject(expected)
      expect(shared).not.toHaveProperty('OWN_UNPICKED')

      // Asking for one more secret replaces the key.
      const { body: next } = await ask({ secrets: ['ONE_MORE'] }, key)
      expect(await needs(next.user_code)).toMatchObject({ kept: ['OWN_TYPED', 'OWN_SAVED'] })
      await fill(next, [{ key: 'ONE_MORE', value: 'more' }])
      expect(await sharedWith((await collect(next.device_code)).body.access_token)).toMatchObject({ ...expected, ONE_MORE: 'more' })

      // Someone else's approval doesn't hand on the first approver's secrets.
      const mate = await joinTeam('e2e-mate')
      const { body: byMate } = await ask({ secrets: [] }, key)
      expect(await needs(byMate.user_code, mate.api)).toMatchObject({ kept: [] })
      await fill(byMate, [], mate.api)
      const read = await sharedWith((await collect(byMate.device_code)).body.access_token)
      expect(read).toMatchObject({ TEAM_TYPED: 'typed-ours' })
      expect(read).not.toHaveProperty('OWN_TYPED')

      // A person's own login reads all of their secrets. An agent can't inherit that.
      const { body: withLogin } = await ask({ secrets: [] }, await loginKey())
      expect(await needs(withLogin.user_code)).toMatchObject({ kept: [] })
    })

    test('a member can share a new secret from the page, but only an admin can link or extend one', async () => {
      const [here, elsewhere] = ctx.environmentIds as [number, number]
      const share = (key: string, environmentId: number) => ctx.api(`/api/teams/${ctx.teamSlug}/secrets`, {
        method: 'POST', body: { key, projectIds: [shopId], values: [{ environmentId, value: 'admins' }] },
      })
      await share('ADMIN_LINK', here)
      await share('ADMIN_EXTEND', elsewhere)
      const mate = await joinTeam('e2e-mate')
      const { body: asked } = await ask({ secrets: ['ADMIN_LINK', 'ADMIN_EXTEND', 'MEMBER_NEW'] })
      expect((await needs(asked.user_code, mate.api)).secrets).toContainEqual({ key: 'ADMIN_LINK', exists: false, sources: [] })
      expect((await needs(asked.user_code)).secrets).toContainEqual({ key: 'ADMIN_LINK', exists: false, sources: [{ from: 'team' }] })

      const link = { key: 'ADMIN_LINK', from: 'team' }
      const extend = { key: 'ADMIN_EXTEND', value: 'members', for: 'team' }
      const add = { key: 'MEMBER_NEW', value: 'new', for: 'team' }
      for (const change of [link, extend]) await expect(fill(asked, [add, change], mate.api)).rejects.toMatchObject({ statusCode: 403 })
      await fill(asked, [add], mate.api)
      const read = await sharedWith((await collect(asked.device_code)).body.access_token)
      expect(read).toMatchObject({ MEMBER_NEW: 'new' })
      expect(Object.keys(read)).not.toEqual(expect.arrayContaining(['ADMIN_LINK']))

      const { body: byAdmin } = await ask({ secrets: ['ADMIN_LINK', 'ADMIN_EXTEND'] })
      await fill(byAdmin, [link, extend])
      expect(await sharedWith((await collect(byAdmin.device_code)).body.access_token)).toMatchObject({ ADMIN_LINK: 'admins', ADMIN_EXTEND: 'members' })
    })
  })

  const sharedWith = async (key: string, environment = 0): Promise<Record<string, string>> => {
    const read = await (await request(`${variablesPath(ctx.environmentIds[environment]!)}?shared=true`, key)).json() as { key: string, value: string }[]
    return Object.fromEntries(read.map(variable => [variable.key, variable.value]))
  }

  /** The key `shelve login` gets. */
  async function loginKey(api = ctx.api): Promise<string> {
    const device = await (await fetch(url('/api/auth/device'), { method: 'POST' })).json()
    await api('/api/auth/device/approve', { method: 'POST', body: { user_code: device.user_code, scopes: { permissions: ['read'] } } })
    return (await collect(device.device_code)).body.access_token
  }

  async function joinTeam(username: string) {
    const { user, cookie } = await seedUser({ username, email: `${username}@shelve.cloud`, emailVerified: true })
    const api = authedFetch(cookie)
    if (!(await api<{ slug: string }[]>('/api/teams')).some(({ slug }) => slug === ctx.teamSlug)) {
      const { token } = await ctx.api<{ token: string }>(`/api/teams/${ctx.teamSlug}/invitations`, { method: 'POST', body: { email: user.email } })
      await api(`/api/invitations/${token}/accept`, { method: 'POST' })
    }
    return { api }
  }

  describe('secrets shared by the team or kept by one person', () => {
    const secretsPath = () => `/api/teams/${ctx.teamSlug}/secrets`
    let production: number

    test('yours win over the project\'s, which win over the team\'s, and only when code will run with them', async () => {
      const [development, other] = ctx.environmentIds as [number, number]
      const save = (key: string, value: string) => ctx.api(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`, {
        method: 'POST', body: { environmentIds: [development], variables: [{ key, value }] },
      })
      for (const key of ['LAYER_TEAM', 'LAYER_PROJECT', 'LAYER_YOU']) {
        await ctx.api(secretsPath(), { method: 'POST', body: { key, projectIds: [ctx.projectId], values: [{ environmentId: development, value: 'team' }] } })
      }
      await save('LAYER_PROJECT', 'project')
      await save('LAYER_YOU', 'project')
      await ctx.api('/api/user/secrets', { method: 'POST', body: { key: 'LAYER_YOU', value: 'you' } })

      const key = await loginKey()
      expect(await sharedWith(key)).toMatchObject({ LAYER_TEAM: 'team', LAYER_PROJECT: 'project', LAYER_YOU: 'you' })
      expect(await sharedWith(key, ctx.environmentIds.indexOf(other))).not.toHaveProperty('LAYER_TEAM')

      // What push, pull and diff see.
      const own = await (await request(variablesPath(development), key)).json() as { key: string, value: string }[]
      expect(own.find(variable => variable.key === 'LAYER_YOU')?.value).toBe('project')
      expect(own.map(variable => variable.key)).not.toContain('LAYER_TEAM')
    })

    test('nobody else, and no key made by hand, reads personal secrets', async () => {
      const mate = await joinTeam('e2e-mate')
      expect(await sharedWith(await loginKey(mate.api))).toMatchObject({ LAYER_YOU: 'project' })
      expect(await mate.api('/api/user/secrets')).toEqual([])

      const { key } = await ctx.api<{ key: string }>('/api/api-keys', {
        method: 'POST', body: { name: 'made-by-hand', scopes: { permissions: ['read'], personalSecrets: { userId: 1 } } },
      })
      expect(await sharedWith(key)).toMatchObject({ LAYER_TEAM: 'team', LAYER_YOU: 'project' })
      expect((await request('/api/user/secrets', await loginKey())).status).toBe(403)

      const [mine] = await ctx.api<{ id: number }[]>('/api/user/secrets')
      await expect(mate.api(`/api/user/secrets/${mine!.id}`, { method: 'PATCH', body: { value: 'x' } })).rejects.toMatchObject({ statusCode: 404 })
      await expect(mate.api(`/api/user/secrets/${mine!.id}`, { method: 'DELETE' })).rejects.toMatchObject({ statusCode: 404 })
    })

    test('an admin decides which environments are production, whatever their name', async () => {
      const mate = await joinTeam('e2e-mate')
      const environmentsUrl = `/api/teams/${ctx.teamSlug}/environments`
      const find = async (name: string) => (await ctx.api<Environment[]>(environmentsUrl)).find(environment => environment.name === name)!
      const key = await loginKey()
      const readsOwn = async (id: number) =>
        (await (await request(`${variablesPath(id)}?shared=true`, key)).json() as { key: string }[]).some(({ key }) => key === 'OWN_SAVED')

      await ctx.api(environmentsUrl, { method: 'POST', body: { name: 'live', isProduction: true } })
      await ctx.api(environmentsUrl, { method: 'POST', body: { name: 'prod-copy' } })
      const [live, copy] = [await find('live'), await find('prod-copy')]
      expect([await readsOwn(live.id), await readsOwn(copy.id)]).toEqual([false, true])

      // A rename alone keeps the mark.
      const update = (body: Record<string, unknown>, api = ctx.api) => api(`${environmentsUrl}/${live.id}`, { method: 'PUT', body })
      await update({ name: 'renamed-live' })
      expect(await readsOwn(live.id)).toBe(false)
      await expect(update({ name: 'renamed-live', isProduction: false }, mate.api)).rejects.toMatchObject({ statusCode: 403 })
      await update({ name: 'renamed-live', isProduction: false })
      expect(await readsOwn(live.id)).toBe(true)

      const { logs } = await ctx.api<AuditLogResponse>(`/api/teams/${ctx.teamSlug}/audit-logs?action=environment.update&limit=2`)
      expect(logs.map(({ summary }) => summary)).toEqual(['Unmarked environment renamed-live as production', 'Renamed environment live to renamed-live'])
      for (const { id } of [live, copy]) await ctx.api(`${environmentsUrl}/${id}`, { method: 'DELETE' })
    })

    test('admins are asked once about unmarked environments, after a member adds a personal secret', async () => {
      const owner = authedFetch((await seedUser({ username: 'e2e-asked', email: 'e2e-asked@shelve.cloud' })).cookie)
      const { slug } = await owner<{ slug: string }>('/api/teams', { method: 'POST', body: { name: 'Asked team' } })
      const member = authedFetch((await seedUser({ username: 'e2e-asked-member', email: 'e2e-asked-member@shelve.cloud' })).cookie)
      const { token } = await owner<{ token: string }>(`/api/teams/${slug}/invitations`, { method: 'POST', body: { email: 'e2e-asked-member@shelve.cloud' } })
      await member(`/api/invitations/${token}/accept`, { method: 'POST' })
      const review = (method = 'GET', api = owner) => api(`/api/teams/${slug}/production-review`, { method })
      for (const name of ['live', 'staging']) await owner(`/api/teams/${slug}/environments`, { method: 'POST', body: { name } })

      // Too early to answer: this must not silence the warning for later.
      expect(await review()).toEqual([])
      expect(await review('POST')).toEqual({ confirmed: [] })

      const { id } = await member<{ id: number }>('/api/user/secrets', { method: 'POST', body: { key: 'MINE', value: 'x' } })
      expect(await review()).toEqual(['live', 'staging'])
      for (const method of ['GET', 'POST']) await expect(review(method, member)).rejects.toMatchObject({ statusCode: 403 })

      const live = (await owner<Environment[]>(`/api/teams/${slug}/environments`)).find(({ name }) => name === 'live')!
      await owner(`/api/teams/${slug}/environments/${live.id}`, { method: 'PUT', body: { name: 'live', isProduction: true } })
      expect(await review()).toEqual(['staging'])
      expect(await review('POST')).toEqual({ confirmed: ['staging'] })
      expect(await review()).toEqual([])

      const { logs } = await owner<AuditLogResponse>(`/api/teams/${slug}/audit-logs?action=environment.review`)
      expect(logs.map(({ summary }) => summary)).toEqual(['Confirmed as not production: staging'])
      await member(`/api/user/secrets/${id}`, { method: 'DELETE' })
      await owner(`/api/teams/${slug}`, { method: 'DELETE' })
    })

    test('personal secrets stay out of production and protected environments', async () => {
      const environments = await ctx.api<Environment[]>(`/api/teams/${ctx.teamSlug}/environments`)
      production = environments.find(({ name }) => name === 'production')!.id
      const key = await loginKey()
      const read = async (projectId: number, environmentId: number) =>
        (await (await request(`/api/teams/${ctx.teamSlug}/projects/${projectId}/variables/env/${environmentId}?shared=true`, key)).json() as { key: string }[]).map(({ key }) => key)
      expect(await read(ctx.projectId, ctx.environmentIds[0]!)).toContain('OWN_SAVED')
      expect(await read(ctx.projectId, production)).not.toContain('OWN_SAVED')

      const locked = (await ctx.api<{ id: number, name: string }[]>(`/api/teams/${ctx.teamSlug}/projects`)).find(({ name }) => name === 'Locked')!
      expect(await read(locked.id, ctx.environmentIds[0]!)).not.toContain('OWN_SAVED')

      const { body: asked } = await ask({ environment: 'production', secrets: ['OWN_SAVED'] })
      expect(await ctx.api(`/api/auth/device/secrets?user_code=${asked.user_code}`)).toMatchObject({ personal: false, secrets: [{ sources: [] }] })
      for (const secret of [{ key: 'OWN_SAVED', from: 'you' }, { key: 'OWN_SAVED', value: 'x', for: 'you' }]) {
        await expect(ctx.api('/api/auth/device/allow', { method: 'POST', body: { user_code: asked.user_code, number: asked.number, secrets: [secret] } }))
          .rejects.toMatchObject({ statusCode: secret.from ? 404 : 403 })
      }
    })

    test('a trusted Amp agent gets the secrets of whoever started the thread, when they allow it', async () => {
      const mate = await joinTeam('e2e-mate')
      await mate.api('/api/user/secrets', { method: 'POST', body: { key: 'MATE_AGENT', value: 'mate', inOwnAgents: true } })
      await mate.api('/api/user/secrets', { method: 'POST', body: { key: 'MATE_PRIVATE', value: 'no' } })
      const { id } = await trust('amp:user:u7:project:p7')
      const start = async (claims: Record<string, unknown>) => {
        const { body } = await login(await ampToken({
          sub: 'user:u7:project:p7', email: 'E2E-mate@shelve.cloud', email_verified: true, thread_non_owner_can_influence: false, ...claims,
        }))
        return Object.keys(await sharedWith(body.key))
      }
      const own = await start({})
      expect(own).toContain('MATE_AGENT')
      expect(own).toContain('LAYER_TEAM')
      expect(own).not.toContain('MATE_PRIVATE')
      // Never those of the admin whose name the key carries.
      expect(own).not.toContain('OWN_SAVED')

      for (const claims of [{ email_verified: false }, { thread_non_owner_can_influence: true }, { thread_non_owner_can_influence: undefined }, { email: 'e2e-stranger@shelve.cloud' }, { email: undefined }])
        expect(await start(claims), JSON.stringify(claims)).not.toContain('MATE_AGENT')
      await ctx.api(`/api/teams/${ctx.teamSlug}/agents/${id}`, { method: 'DELETE' })
    })

    test('a team secret changes for every project at once, within the roles and protections of variables', async () => {
      const [development] = ctx.environmentIds as [number]
      const mate = await joinTeam('e2e-mate')
      const projects = await ctx.api<{ id: number, name: string }[]>(`/api/teams/${ctx.teamSlug}/projects`)
      const shop = projects.find(({ name }) => name === 'Shop')!.id
      const locked = projects.find(({ name }) => name === 'Locked')!.id
      const key = await loginKey()
      const values = async (projectId: number, environmentId = development) =>
        (await (await request(`/api/teams/${ctx.teamSlug}/projects/${projectId}/variables/env/${environmentId}?shared=true`, key)).json() as { key: string, value: string }[])
          .find(variable => variable.key === 'ROTATED')?.value

      const { id } = await mate.api<{ id: number }>(secretsPath(), {
        method: 'POST', body: { key: 'ROTATED', projectIds: [ctx.projectId, shop], values: [{ environmentId: development, value: 'v1' }, { environmentId: production, value: 'live' }] },
      })
      expect([await values(ctx.projectId), await values(shop), await values(shop, production)]).toEqual(['v1', 'v1', 'live'])

      const rotate = (body: Record<string, unknown>, api = ctx.api) => api(`${secretsPath()}/${id}`, { method: 'PUT', body })
      const change = { projectIds: [ctx.projectId, shop], values: [{ environmentId: development, value: 'v2' }] }
      await expect(rotate(change, mate.api)).rejects.toMatchObject({ statusCode: 403 })
      await rotate(change)
      expect([await values(ctx.projectId), await values(shop), await values(shop, production)]).toEqual(['v2', 'v2', 'live'])

      // The protected project would get the values that are already there.
      await expect(rotate({ projectIds: [shop, locked], values: [] })).rejects.toMatchObject({ statusCode: 403 })
      await rotate({ projectIds: [shop], values: [{ environmentId: production, value: null }] })
      expect([await values(ctx.projectId), await values(shop), await values(shop, production)]).toEqual([undefined, 'v2', undefined])

      const listed = await ctx.api<Record<string, unknown>[]>(secretsPath())
      expect(listed.find(secret => secret.id === id)).toMatchObject({ key: 'ROTATED', projectIds: [shop], environmentIds: [development] })
      expect(JSON.stringify(listed)).not.toContain('value')
      await expect(ctx.api(secretsPath(), { method: 'POST', body: { key: 'ROTATED', projectIds: [], values: [] } })).rejects.toMatchObject({ statusCode: 409 })

      const stranger = authedFetch((await seedUser({ username: 'e2e-stranger', email: 'e2e-stranger@shelve.cloud' })).cookie)
      await expect(stranger(secretsPath())).rejects.toMatchObject({ statusCode: 403 })
      const strangerTeam = (await stranger<{ slug: string }[]>('/api/teams'))[0]!.slug
      await expect(stranger(`/api/teams/${strangerTeam}/secrets/${id}`, { method: 'PUT', body: change })).rejects.toMatchObject({ statusCode: 404 })
      await expect(stranger(`/api/teams/${strangerTeam}/secrets`, { method: 'POST', body: { key: 'REACH', projectIds: [shop], values: [] } })).rejects.toMatchObject({ statusCode: 404 })

      await expect(mate.api(`${secretsPath()}/${id}`, { method: 'DELETE' })).rejects.toMatchObject({ statusCode: 403 })
      await ctx.api(`${secretsPath()}/${id}`, { method: 'DELETE' })
      expect(await values(shop)).toBeUndefined()
    })
  })
}
