import { createHash } from 'node:crypto'
import { request } from 'node:http'
import { url, fetch } from '@nuxt/test-utils/e2e'
import { test, expect } from 'vitest'
import type { ApiKeyScopes } from '@types'
import type { E2EContext } from '../helpers'
import { authedFetch, seedUser } from '../helpers'

type Team = { id: number; slug: string; members: { id: number; role: string; user: { email: string } }[] }
type Project = { id: number; name: string; teamId: number }
type Environment = { id: number; name: string }
type Variable = { key: string; values: { environmentId: number; value: string }[] }

/** Sends `path` exactly as written, without the URL normalization `fetch` applies. */
function rawRequest(path: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}): Promise<number> {
  const { hostname, port } = new URL(url('/'))
  return new Promise((resolve, reject) => {
    const req = request({ hostname, port, path, method: init.method ?? 'GET', headers: { 'Content-Type': 'application/json', ...init.headers } }, (res) => {
      res.resume()
      resolve(res.statusCode!)
    })
    req.on('error', reject)
    req.end(init.body ? JSON.stringify(init.body) : undefined)
  })
}

function withToken(token: string, path: string, init: { method?: string; body?: unknown } = {}) {
  return fetch(url(path), {
    method: init.method,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  })
}

export function registerAccessControlTests(ctx: E2EContext) {
  const intruderEmail = 'e2e-intruder@shelve.cloud'
  let team: Team
  let otherTeam: Team
  let otherProject: Project
  let environments: Environment[]
  let intruder: ReturnType<typeof authedFetch>
  let intruderTeamSlug: string

  async function createToken(name: string, scopes: ApiKeyScopes): Promise<string> {
    const created = await ctx.api<{ key: string }>('/api/api-keys', {
      method: 'POST',
      body: { name, scopes },
    })
    return created.key
  }

  test('setup: a second team with its own project', async () => {
    team = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    otherTeam = await ctx.api<Team>('/api/teams', { method: 'POST', body: { name: 'E2E Other' } })
    otherProject = await ctx.api<Project>(`/api/teams/${otherTeam.slug}/projects`, {
      method: 'POST',
      body: { name: 'Other App' },
    })
    environments = await ctx.api<Environment[]>(`/api/teams/${ctx.teamSlug}/environments`)
  })

  test('a token restricted to one team cannot read another team', async () => {
    const token = await createToken('one-team-read', { permissions: ['read'], teamIds: [team.id] })

    const projects = await withToken(token, `/api/teams/${otherTeam.slug}/projects`)
    expect(projects.status).toBe(403)

    const environment = await withToken(token, `/api/teams/${otherTeam.slug}/environments/development`)
    expect(environment.status).toBe(403)

    const project = await withToken(token, `/api/teams/${otherTeam.slug}/projects/${otherProject.id}`)
    expect(project.status).toBe(403)

    const own = await withToken(token, `/api/teams/${ctx.teamSlug}/projects`)
    expect(own.status).toBe(200)
  })

  test('a token restricted to one team only lists that team', async () => {
    const token = await createToken('one-team-list', { permissions: ['read'], teamIds: [team.id] })
    const res = await withToken(token, '/api/teams')
    expect(res.status).toBe(200)
    const teams = await res.json() as Team[]
    expect(teams.map(t => t.id)).toEqual([team.id])
  })

  test('a read-only token cannot create a project', async () => {
    const token = await createToken('read-only', { permissions: ['read'], teamIds: [team.id] })

    const res = await withToken(token, `/api/teams/${ctx.teamSlug}/projects`, {
      method: 'POST',
      body: { name: 'Should Not Exist' },
    })
    expect(res.status).toBe(403)

    const projects = await ctx.api<Project[]>(`/api/teams/${ctx.teamSlug}/projects`)
    expect(projects.some(p => p.name === 'Should Not Exist')).toBe(false)
  })

  test('a token restricted to one project only sees that project', async () => {
    const token = await createToken('one-project', { permissions: ['read', 'write'], projectIds: [ctx.projectId] })

    const list = await withToken(token, `/api/teams/${ctx.teamSlug}/projects`)
    expect(list.status).toBe(200)
    const projects = await list.json() as Project[]
    expect(projects.map(p => p.id)).toEqual([ctx.projectId])

    const otherTeamRes = await withToken(token, `/api/teams/${otherTeam.slug}/environments`)
    expect(otherTeamRes.status).toBe(403)

    const create = await withToken(token, `/api/teams/${ctx.teamSlug}/projects`, {
      method: 'POST',
      body: { name: 'Out Of Scope' },
    })
    expect(create.status).toBe(403)

    const auditLogs = await withToken(token, `/api/teams/${ctx.teamSlug}/audit-logs`)
    expect(auditLogs.status).toBe(403)
  })

  test('a token restricted to one environment only reads that environment', async () => {
    const [allowed, denied] = environments
    const token = await createToken('one-env', { permissions: ['read'], environmentIds: [allowed!.id] })

    const variablesRes = await withToken(token, `/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`)
    expect(variablesRes.status).toBe(200)
    const variables = await variablesRes.json() as Variable[]
    expect(variables.length).toBeGreaterThan(0)
    for (const variable of variables) {
      for (const value of variable.values) expect(value.environmentId).toBe(allowed!.id)
    }

    const deniedEnv = await withToken(token, `/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables/env/${denied!.id}`)
    expect(deniedEnv.status).toBe(403)

    const envList = await withToken(token, `/api/teams/${ctx.teamSlug}/environments`)
    const envs = await envList.json() as Environment[]
    expect(envs.map(e => e.id)).toEqual([allowed!.id])
  })

  test('a token only reaches the routes it is meant for, however the path is written', async () => {
    const token = await createToken('path-tricks', { permissions: ['read', 'write'], projectIds: [ctx.projectId] })
    const headers = { Authorization: `Bearer ${token}` }
    const before = await ctx.api<unknown[]>('/api/api-keys')

    expect(await rawRequest('/api/api-keys%3F/%2e%2e/teams/x', { method: 'POST', headers, body: { name: 'minted' } })).toBe(403)
    expect(await rawRequest('/api/api-keys%3F/../teams/x', { method: 'POST', headers, body: { name: 'minted' } })).toBe(403)
    expect(await rawRequest('/api/user%3F/%2e%2e/teams/x', { method: 'DELETE', headers })).toBe(403)
    expect(await rawRequest('/api/teams/', { method: 'POST', headers, body: { name: 'Token Team' } })).toBe(403)

    expect(await ctx.api<unknown[]>('/api/api-keys')).toHaveLength(before.length)
    expect(await rawRequest(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}`, { headers })).toBe(200)
  })

  test('a token cannot create or list tokens', async () => {
    const token = await createToken('full-access', { permissions: ['read', 'write'] })

    const create = await withToken(token, '/api/api-keys', {
      method: 'POST',
      body: { name: 'minted-by-token' },
    })
    expect(create.status).toBe(403)

    const list = await withToken(token, '/api/api-keys')
    expect(list.status).toBe(403)
  })

  test('the session of a token request cannot be replayed as a cookie', async () => {
    const token = await createToken('cookie-replay', { permissions: ['read'], teamIds: [team.id] })
    const res = await withToken(token, '/api/user/me')
    expect(res.status).toBe(200)

    // A token request never gets a session cookie it could replay without the token.
    expect(res.headers.getSetCookie().filter(c => c.includes('session_token'))).toEqual([])
    const cookie = res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')

    const replay = await fetch(url('/api/user/me'), { headers: { Cookie: cookie } })
    expect(replay.status).toBe(401)
  })

  test('setup: an intruder who is a member of the team and owns another team', async () => {
    const seeded = await seedUser({ username: 'e2e-intruder', email: intruderEmail })
    intruder = authedFetch(seeded.cookie)
    const invitation = await ctx.api<{ token: string }>(`/api/teams/${ctx.teamSlug}/invitations`, {
      method: 'POST',
      body: { email: intruderEmail, role: 'member' },
    })
    await intruder(`/api/invitations/${invitation.token}/accept`, { method: 'POST' })
    const intruderTeam = await intruder<Team>('/api/teams', { method: 'POST', body: { name: 'E2E Intruder' } })
    intruderTeamSlug = intruderTeam.slug
  })

  test('team responses never include one-time login codes', async () => {
    const teams = [
      await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`),
      ...await ctx.api<Team[]>('/api/teams'),
    ]
    for (const { members } of teams) {
      for (const { user } of members) {
        expect(user).not.toHaveProperty('otpCode')
        expect(user).not.toHaveProperty('otpToken')
      }
    }
  })

  test('a token restricted to a project or an environment sees its owner in the team, but no teammate', async () => {
    const paths = [`/api/teams/${ctx.teamSlug}`, `/api/teams?slug=${ctx.teamSlug}`, '/api/teams']
    const readMembers = async (token: string) => {
      const emails: string[][] = []
      for (const path of paths) {
        const found = [await (await withToken(token, path)).json()].flat() as Team[]
        emails.push(found.find(({ slug }) => slug === ctx.teamSlug)!.members.map(({ user }) => user.email).sort())
      }
      return emails
    }
    const read: ApiKeyScopes = { permissions: ['read'] }
    // The mate joined in the agent tests.
    const everyone = ['e2e@shelve.cloud', 'e2e-mate@shelve.cloud', intruderEmail].sort()

    for (const scope of [{ projectIds: [ctx.projectId] }, { environmentIds: [environments[0]!.id] }]) {
      expect(await readMembers(await createToken('no-teammates', { ...read, ...scope }))).toEqual(paths.map(() => ['e2e@shelve.cloud']))
    }
    // Asked after the restricted tokens: the team is cached, so what they get must not stick.
    expect(await readMembers(await createToken('whole-team', { ...read, teamIds: [team.id] }))).toEqual(paths.map(() => everyone))
  })

  test('looking a team up by slug requires being a member', async () => {
    await expect(intruder(`/api/teams?slug=${otherTeam.slug}`)).rejects.toMatchObject({ statusCode: 403 })
  })

  test('only admins and owners read the audit log', async () => {
    const auditLogs = `/api/teams/${ctx.teamSlug}/audit-logs`
    await expect(intruder(auditLogs)).rejects.toMatchObject({ statusCode: 403 })

    const membership = (await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)).members.find(m => m.user.email === intruderEmail)!
    await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'admin' } })
    try {
      await expect(intruder(auditLogs)).resolves.toMatchObject({ logs: expect.any(Array) })
    } finally {
      // Later tests expect the intruder to be a member.
      await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'member' } })
    }
  })

  test('owners revoke a member\'s API key on their team only, and admins only list them', async () => {
    type Listed = { id: number; name: string; scopes: ApiKeyScopes; user: { email: string } }
    const intruderTeamId = (await intruder<Team>(`/api/teams/${intruderTeamSlug}`)).id
    const intruderKey = (name: string, scopes: ApiKeyScopes) =>
      intruder<{ id: number; key: string }>('/api/api-keys', { method: 'POST', body: { name, scopes } })
    const bothTeams = await intruderKey('both-teams', { permissions: ['read'], teamIds: [team.id, intruderTeamId] })
    const thisTeam = await intruderKey('this-team', { permissions: ['read'], teamIds: [team.id] })
    const elsewhere = await intruderKey('elsewhere', { permissions: ['read'], teamIds: [intruderTeamId] })
    const apiKeys = `/api/teams/${ctx.teamSlug}/api-keys`

    const listed = await ctx.api<Listed[]>(apiKeys)
    expect(listed.filter(k => k.user.email === intruderEmail).map(k => k.name).sort()).toEqual(['both-teams', 'this-team'])
    // The intruder's other team isn't the owner's business.
    expect(listed.find(k => k.id === bothTeams.id)!.scopes.teamIds).toEqual([team.id])

    await expect(intruder(apiKeys)).rejects.toMatchObject({ statusCode: 403 })
    const membership = (await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)).members.find(m => m.user.email === intruderEmail)!
    await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'admin' } })
    try {
      await expect(intruder<Listed[]>(apiKeys)).resolves.toContainEqual(expect.objectContaining({ id: thisTeam.id }))
      await expect(intruder(`${apiKeys}/${thisTeam.id}`, { method: 'DELETE' })).rejects.toMatchObject({ statusCode: 403 })
    } finally {
      await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'member' } })
    }

    // An API key, even the owner's own full-access one, can't list or revoke keys.
    const ownerKey = await createToken('team-keys-by-key', { permissions: ['read', 'write'] })
    expect((await withToken(ownerKey, apiKeys)).status).toBe(403)
    expect((await withToken(ownerKey, `${apiKeys}/${thisTeam.id}`, { method: 'DELETE' })).status).toBe(403)

    await expect(ctx.api(`${apiKeys}/${elsewhere.id}`, { method: 'DELETE' })).rejects.toMatchObject({ statusCode: 404 })
    expect((await withToken(elsewhere.key, `/api/teams/${intruderTeamSlug}/projects`)).status).toBe(200)

    // A key that also reaches another of the member's teams keeps working there.
    await expect(ctx.api(`${apiKeys}/${bothTeams.id}`, { method: 'DELETE' })).resolves.toEqual({ deleted: false })
    expect((await withToken(bothTeams.key, `/api/teams/${ctx.teamSlug}/projects`)).status).toBe(403)
    expect((await withToken(bothTeams.key, `/api/teams/${intruderTeamSlug}/projects`)).status).toBe(200)

    await expect(ctx.api(`${apiKeys}/${thisTeam.id}`, { method: 'DELETE' })).resolves.toEqual({ deleted: true })
    expect((await withToken(thisTeam.key, `/api/teams/${ctx.teamSlug}/projects`)).status).toBe(401)

    expect((await ctx.api<Listed[]>(apiKeys)).filter(k => k.user.email === intruderEmail)).toEqual([])
    const { logs } = await ctx.api<{ logs: { action: string; summary: string }[] }>(`/api/teams/${ctx.teamSlug}/audit-logs?action=token.revoke`)
    expect(logs.map(log => log.summary)).toEqual(['Revoked e2e-intruder\'s API key this-team', 'Revoked e2e-intruder\'s API key both-teams'])
  })

  test('members add values, but only admins change a value that is already set', async () => {
    const environmentId = environments[0]!.id
    const variablesUrl = `/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`
    const push = (as: typeof intruder, variables: { key: string; value: string }[]) =>
      as(variablesUrl, { method: 'POST', body: { environmentIds: [environmentId], variables } })
    const valueOf = async (key: string) => {
      const variables = await ctx.api<Variable[]>(variablesUrl)
      return variables.find(v => v.key === key)?.values.find(v => v.environmentId === environmentId)?.value
    }

    await push(ctx.api, [{ key: 'E2E_SHARED', value: 'set-by-owner' }])
    // Pushing the same value again, or a new key, goes through.
    await push(intruder, [{ key: 'E2E_SHARED', value: 'set-by-owner' }, { key: 'E2E_ADDED_BY_MEMBER', value: 'new' }])
    // One changed value refuses the whole push, so its new keys aren't saved either.
    await expect(push(intruder, [{ key: 'E2E_SHARED', value: 'changed' }, { key: 'E2E_NOT_SAVED', value: 'new' }]))
      .rejects.toMatchObject({ statusCode: 403, data: { statusMessage: expect.stringContaining('E2E_SHARED') } })
    expect(await valueOf('E2E_SHARED')).toBe('set-by-owner')
    expect(await valueOf('E2E_ADDED_BY_MEMBER')).toBe('new')
    expect(await valueOf('E2E_NOT_SAVED')).toBeUndefined()

    const membership = (await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)).members.find(m => m.user.email === intruderEmail)!
    await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'admin' } })
    try {
      await push(intruder, [{ key: 'E2E_SHARED', value: 'changed-by-admin' }])
    } finally {
      // Later tests expect the intruder to be a member.
      await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'member' } })
    }
    expect(await valueOf('E2E_SHARED')).toBe('changed-by-admin')
  })

  test('an admin of one team cannot change member roles in another team', async () => {
    const before = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    const membership = before.members.find(m => m.user.email === intruderEmail)!

    await expect(intruder(`/api/teams/${intruderTeamSlug}/members/${membership.id}`, {
      method: 'PUT',
      body: { role: 'owner' },
    })).rejects.toMatchObject({ statusCode: 404 })

    const after = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    expect(after.members.find(m => m.id === membership.id)?.role).toBe('member')
  })

  test('an admin cannot make anyone an owner or change the owner', async () => {
    const before = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    const membership = before.members.find(m => m.user.email === intruderEmail)!
    const owner = before.members.find(m => m.role === 'owner')!
    await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'admin' } })

    await expect(intruder(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, {
      method: 'PUT',
      body: { role: 'owner' },
    })).rejects.toMatchObject({ statusCode: 403 })
    await expect(intruder(`/api/teams/${ctx.teamSlug}/members`, {
      method: 'POST',
      body: { email: intruderEmail, role: 'owner' },
    })).rejects.toMatchObject({ statusCode: 403 })
    await expect(intruder(`/api/teams/${ctx.teamSlug}/members/${owner.id}`, {
      method: 'PUT',
      body: { role: 'member' },
    })).rejects.toMatchObject({ statusCode: 403 })
    await expect(intruder(`/api/teams/${ctx.teamSlug}/members`, {
      method: 'POST',
      body: { email: owner.user.email, role: 'member' },
    })).rejects.toMatchObject({ statusCode: 403 })
    await expect(intruder(`/api/teams/${ctx.teamSlug}/invitations`, {
      method: 'POST',
      body: { email: 'e2e-invitee@shelve.cloud', role: 'owner' },
    })).rejects.toMatchObject({ statusCode: 403 })

    // An admin still manages roles up to their own.
    await intruder(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'member' } })

    const after = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    expect(after.members.find(m => m.id === owner.id)?.role).toBe('owner')
    expect(after.members.find(m => m.id === membership.id)?.role).toBe('member')
    const invitations = await ctx.api<{ email: string }[]>(`/api/teams/${ctx.teamSlug}/invitations`)
    expect(invitations.some(i => i.email === 'e2e-invitee@shelve.cloud')).toBe(false)
  })

  test('people join a team only by accepting an invitation', async () => {
    const outsider = await seedUser({ username: 'e2e-outsider', email: 'e2e-outsider@shelve.cloud' })
    const added = ctx.api(`/api/teams/${ctx.teamSlug}/members`, { method: 'POST', body: { email: 'e2e-outsider@shelve.cloud' } })
    const unknown = ctx.api(`/api/teams/${ctx.teamSlug}/members`, { method: 'POST', body: { email: 'nobody@shelve.cloud' } })
    // The same answer whether or not the email has an account.
    await expect(added).rejects.toMatchObject({ statusCode: 404, data: { statusMessage: 'Member not found' } })
    await expect(unknown).rejects.toMatchObject({ statusCode: 404, data: { statusMessage: 'Member not found' } })

    const outsiderTeams = await authedFetch(outsider.cookie)<Team[]>('/api/teams')
    expect(outsiderTeams.some(t => t.slug === ctx.teamSlug)).toBe(false)
  })

  test('an invitation only grants a role its sender can still grant', async () => {
    const invitee = await seedUser({ username: 'e2e-invitee2', email: 'e2e-invitee2@shelve.cloud' })
    const team = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    const membership = team.members.find(m => m.user.email === intruderEmail)!
    await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'admin' } })

    const invitation = await intruder<{ id: number; token: string }>(`/api/teams/${ctx.teamSlug}/invitations`, {
      method: 'POST',
      body: { email: 'e2e-invitee2@shelve.cloud', role: 'admin' },
    })
    const memberInvitation = await intruder<{ token: string }>(`/api/teams/${ctx.teamSlug}/invitations`, {
      method: 'POST',
      body: { email: 'e2e-invitee3@shelve.cloud', role: 'member' },
    })
    const ownerInvitation = await ctx.api<{ id: number }>(`/api/teams/${ctx.teamSlug}/invitations`, {
      method: 'POST',
      body: { email: 'e2e-future-owner@shelve.cloud', role: 'owner' },
    })
    await expect(intruder(`/api/teams/${ctx.teamSlug}/invitations/${ownerInvitation.id}`, { method: 'DELETE' }))
      .rejects.toMatchObject({ statusCode: 403 })

    await ctx.api(`/api/teams/${ctx.teamSlug}/members/${membership.id}`, { method: 'PUT', body: { role: 'member' } })
    await expect(authedFetch(invitee.cookie)(`/api/invitations/${invitation.token}/accept`, { method: 'POST' }))
      .rejects.toMatchObject({ statusCode: 403 })
    const memberInvitee = await seedUser({ username: 'e2e-invitee3', email: 'e2e-invitee3@shelve.cloud' })
    await expect(authedFetch(memberInvitee.cookie)(`/api/invitations/${memberInvitation.token}/accept`, { method: 'POST' }))
      .rejects.toMatchObject({ statusCode: 403 })

    const after = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    expect(after.members.some(m => m.user.email === 'e2e-invitee2@shelve.cloud')).toBe(false)
    expect(after.members.some(m => m.user.email === 'e2e-invitee3@shelve.cloud')).toBe(false)
    await ctx.api(`/api/teams/${ctx.teamSlug}/invitations/${ownerInvitation.id}`, { method: 'DELETE' })
  })

  test('declining an invitation needs the invited account', async () => {
    const invitation = await ctx.api<{ id: number; token: string }>(`/api/teams/${ctx.teamSlug}/invitations`, {
      method: 'POST',
      body: { email: 'e2e-decliner@shelve.cloud', role: 'member' },
    })
    expect((await fetch(url(`/api/invitations/${invitation.token}/decline`), { method: 'POST' })).status).toBe(401)
    await expect(intruder(`/api/invitations/${invitation.token}/decline`, { method: 'POST' })).rejects.toMatchObject({ statusCode: 403 })
    await ctx.api(`/api/teams/${ctx.teamSlug}/invitations/${invitation.id}`, { method: 'DELETE' })
  })

  test('a team keeps at least one owner', async () => {
    const team = await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)
    const owner = team.members.find(m => m.role === 'owner')!
    await expect(ctx.api(`/api/teams/${ctx.teamSlug}/members/${owner.id}`, { method: 'PUT', body: { role: 'member' } }))
      .rejects.toMatchObject({ statusCode: 409 })
    await expect(ctx.api(`/api/teams/${ctx.teamSlug}/members/${owner.id}`, { method: 'DELETE' }))
      .rejects.toMatchObject({ statusCode: 409 })
  })

  test('team slugs only use letters, digits and dashes', async () => {
    await expect(intruder(`/api/teams/${intruderTeamSlug}`, { method: 'PUT', body: { slug: `:${ctx.teamSlug}` } }))
      .rejects.toMatchObject({ statusCode: 409 })
    await expect(intruder(`/api/teams/${intruderTeamSlug}`, { method: 'PUT', body: { slug: '' } }))
      .rejects.toMatchObject({ statusCode: 400 })

    const renamed = await intruder<Team>(`/api/teams/${intruderTeamSlug}`, { method: 'PUT', body: { slug: 'E2E Intruder & Co' } })
    expect(renamed.slug).toBe('e2e-intruder-co')
    intruderTeamSlug = renamed.slug
    expect((await ctx.api<Team>(`/api/teams/${ctx.teamSlug}`)).id).toBe(team.id)
  })

  test('a project lookup by name only matches that exact name', async () => {
    await expect(ctx.api(`/api/teams/${ctx.teamSlug}/projects/name/%25`)).rejects.toMatchObject({ statusCode: 400 })
  })

  test('email preview endpoints are for platform admins only', async () => {
    const body = { email: 'someone@shelve.cloud', username: 'someone', otp: '123456' }
    expect((await fetch(url('/api/mail/welcome'), { method: 'POST', body: JSON.stringify(body) })).status).toBe(401)
    await expect(ctx.api('/api/mail/otp', { method: 'POST', body })).rejects.toMatchObject({ statusCode: 403 })
  })

  test('the GitHub App is only linked when GitHub lists it for the user', async () => {
    const res = await fetch(url('/api/github/apps/complete?installation_id=123'), {
      headers: { Cookie: ctx.sessionCookie },
      redirect: 'manual',
    })
    expect(res.headers.get('location')).toContain('setup=signin-required')
    expect(await ctx.api<unknown[]>('/api/github/apps')).toEqual([])
  })

  test('GitHub repositories and secrets need a GitHub sign-in', async () => {
    const signInRequired = { statusCode: 403, data: { data: { reason: 'github-sign-in-required' } } }
    await expect(ctx.api('/api/github/repos')).rejects.toMatchObject(signInRequired)
    await expect(ctx.api('/api/github/secrets', {
      method: 'POST',
      body: { repository: 'acme/app', variables: [{ key: 'API_KEY', value: 'value' }] },
    })).rejects.toMatchObject(signInRequired)

    await expect(ctx.api(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`, {
      method: 'POST',
      body: { environmentIds: [environments[0]!.id], variables: [{ key: 'E2E_GITHUB_SYNC', value: 'value' }], syncWithGitHub: true },
    })).rejects.toMatchObject(signInRequired)
    const variables = await ctx.api<Variable[]>(`/api/teams/${ctx.teamSlug}/projects/${ctx.projectId}/variables`)
    expect(variables.some(v => v.key === 'E2E_GITHUB_SYNC')).toBe(false)
  })

  test('a GitHub repository name cannot be `.` or `..`', async () => {
    for (const repository of ['acme/..', 'acme/.', 'https://github.com/acme/..', '../acme']) {
      await expect(ctx.api('/api/github/secrets', {
        method: 'POST',
        body: { repository, variables: [{ key: 'API_KEY', value: 'value' }] },
      })).rejects.toMatchObject({ statusCode: 400 })
    }
  })

  test('pages cannot be framed by other sites', async () => {
    const res = await fetch(url('/login'))
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('content-security-policy')).toContain('frame-ancestors \'none\'')
  })

  test('the enforced content security policy allows exactly the inline scripts the page ships', async () => {
    const res = await fetch(url('/login'))
    const html = await res.text()
    const scriptSrc = res.headers.get('content-security-policy')?.split(';').find(directive => directive.trim().startsWith('script-src'))
    const inlineScripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(([, attributes, content]) => content && !attributes!.includes('application/json'))

    expect(inlineScripts.length).toBeGreaterThan(0)
    expect(scriptSrc?.match(/'sha256-/g)).toHaveLength(inlineScripts.length)
    for (const [, , content] of inlineScripts) {
      expect(scriptSrc).toContain(`'sha256-${createHash('sha256').update(content!).digest('base64')}'`)
    }
  })

  test('the CSP report endpoint takes 60 requests an hour from one address, then refuses', async () => {
    const report = () => fetch(url('/api/csp-report'), { method: 'POST', headers: { 'Content-Type': 'application/reports+json' }, body: '[]' })
    for (let i = 1; i <= 60; i++) expect((await report()).status).toBe(204)
    expect((await report()).status).toBe(429)
  })

  test('browsers are told not to guess the type of pages and API responses', async () => {
    // A page and a signed-in API call that both succeed: error responses already carried the header before.
    const page = await fetch(url('/login'))
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('text/html')
    const api = await fetch(url(`/api/teams/${ctx.teamSlug}`), { headers: { Cookie: ctx.sessionCookie } })
    expect(api.status).toBe(200)
    for (const res of [page, api]) expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  })

  test('request bodies over 4.5 MiB are refused before a route reads them, with or without a declared length', async () => {
    const post = (path: string, body: BodyInit, init: RequestInit = {}) =>
      fetch(url(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, ...init })
    const oversized = JSON.stringify({ pad: 'x'.repeat(5 * 1024 * 1024) })

    expect((await post('/api/auth/device', oversized)).status).toBe(413)
    // A stream is sent chunked, without a Content-Length to check up front.
    expect((await post('/api/auth/device', new Blob([oversized]).stream(), { duplex: 'half' } as RequestInit)).status).toBe(413)

    // Just under the limit, the body still reaches the route, which rejects the unknown code.
    const underLimit = await post('/api/auth/device/token', JSON.stringify({ device_code: 'unknown', pad: 'x'.repeat(4 * 1024 * 1024) }))
    expect(underLimit.status).toBe(400)
    expect((await underLimit.json()).statusMessage).toBe('Invalid device code')
  })

  test('an admin of one team cannot rename environments of another team', async () => {
    const target = environments[0]!
    await expect(intruder(`/api/teams/${intruderTeamSlug}/environments/${target.id}`, {
      method: 'PUT',
      body: { name: 'hijacked' },
    })).rejects.toMatchObject({ statusCode: 404 })

    const envs = await ctx.api<Environment[]>(`/api/teams/${ctx.teamSlug}/environments`)
    expect(envs.find(e => e.id === target.id)?.name).toBe(target.name)
  })

  test('cleanup: remove the extra teams', async () => {
    await intruder(`/api/teams/${intruderTeamSlug}`, { method: 'DELETE' })
    await ctx.api(`/api/teams/${otherTeam.slug}`, { method: 'DELETE' })
  })
}
