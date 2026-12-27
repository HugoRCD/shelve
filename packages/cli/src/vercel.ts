import { getVercelOidcToken } from '@vercel/oidc'
import type { AgentLoginInput, AgentLoginResponse, Environment, EnvVarExport, Project } from '@types'

/** Sign in again this long before the key expires, so it can't expire during a request. */
const RENEW_BEFORE_MS = 60_000

export type SecretsOptions = {
  /** The team's slug. */
  team: string
  project: string
  environment: string
  /** Your Shelve server, when you host it yourself. */
  url?: string
}

const logins = new Map<string, Promise<AgentLoginResponse>>()

async function request<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const body = await response.json().catch(() => undefined)
  if (response.ok) return body as T

  // The key was revoked. The next call signs in again.
  if (response.status === 401) logins.clear()
  const reason = body?.statusMessage ?? `HTTP ${response.status}`
  const identity = body?.data?.identity
  throw new Error(`Shelve: ${reason}${identity ? `. A team admin can trust this identity in Team → Agents: ${identity}` : ''}`)
}

async function login(url: string, team: string, project: string): Promise<AgentLoginResponse> {
  const body: AgentLoginInput = { token: await getVercelOidcToken({ audience: new URL(url).origin }), team, project }
  return request(`${url}/api/auth/agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function getKey(url: string, team: string, project: string): Promise<string> {
  const id = JSON.stringify([url, team, project])
  // Stored before anything is awaited, so tools that run at the same time share one sign-in.
  const next = Promise.resolve(logins.get(id)).then(current =>
    current && Date.parse(current.expiresAt) - RENEW_BEFORE_MS > Date.now() ? current : login(url, team, project))
  logins.set(id, next)
  next.catch(() => logins.delete(id))
  return (await next).key
}

/**
 * Reads a project's secrets from code running on Vercel, such as an Eve agent's tools, without a stored API key.
 * Signs in as the Vercel project, which a team admin trusts once in Team → Agents. Call it while handling a request.
 *
 * @returns The current values by name. Each call reads them again, so a rotated secret applies without a deploy.
 */
export async function getSecrets({ team, project, environment, url = 'https://app.shelve.cloud' }: SecretsOptions): Promise<Record<string, string>> {
  const base = url.replace(/\/+$/, '')
  const init = { headers: { Authorization: `Bearer ${await getKey(base, team, project)}` } }
  const teamUrl = `${base}/api/teams/${encodeURIComponent(team)}`

  const [{ id: projectId }, { id: environmentId }] = await Promise.all([
    request<Project>(`${teamUrl}/projects/name/${encodeURIComponent(project)}`, init),
    request<Environment>(`${teamUrl}/environments/${encodeURIComponent(environment)}`, init),
  ])
  const variables = await request<EnvVarExport[]>(`${teamUrl}/projects/${projectId}/variables/env/${environmentId}?shared=true`, init)
  return Object.fromEntries(variables.map(({ key, value }) => [key, value]))
}
