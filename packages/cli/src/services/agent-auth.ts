import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { request } from 'node:http'
import { delimiter, join } from 'node:path'
import { promisify } from 'node:util'
import { ofetch, FetchError } from 'ofetch'
import type { AgentLoginInput, AgentLoginResponse, ShelveConfig } from '@types'
import { debugLog } from '../constants'
import { AgentApprovalService } from './agent-approval'
import { CliError } from './api-error'

const execFileAsync = promisify(execFile)

const MINT_TIMEOUT_MS = 10_000
/** Sign in again this long before the key expires, so it can't expire during a request. */
const RENEW_BEFORE_MS = 60_000

/** Asks the Amp CLI for the orb's identity. The `project` subject also works in setup scripts, which have no thread. */
async function mintAmpToken(audience: string): Promise<string> {
  const { stdout } = await execFileAsync(
    'amp',
    ['orb', 'id-token', '--audience', audience, '--subject-scope', 'project', '--ttl-seconds', '60'],
    { timeout: MINT_TIMEOUT_MS },
  )
  return stdout.trim()
}

/** Asks the Cursor cloud agent's local socket for its identity. */
function mintCursorToken(socketPath: string, audience: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = request({
      socketPath,
      path: '/v1/tokens/oidc',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      timeout: MINT_TIMEOUT_MS,
    }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => {
        body += chunk 
      })
      res.on('end', () => {
        try {
          const { token, error } = JSON.parse(body) as { token?: string, error?: string }
          if (token) resolve(token)
          else reject(new Error(error || `HTTP ${res.statusCode}`))
        } catch (err) {
          reject(err as Error)
        }
      })
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('timed out')))
    req.on('error', reject)
    req.end(JSON.stringify({ aud: audience }))
  })
}

/** Asks Devin's own CLI, which the `setup-devin-oidc` blueprint action installs. */
async function mintDevinToken(audience: string): Promise<string> {
  const { stdout } = await execFileAsync('devin-oidc', ['token', '--audience', audience], { timeout: MINT_TIMEOUT_MS })
  return stdout.trim()
}

/** Asks GitHub for the job's identity. The variables only exist in jobs with the `id-token: write` permission. */
async function mintGitHubToken(requestUrl: string, requestToken: string, audience: string): Promise<string> {
  const url = new URL(requestUrl)
  url.searchParams.set('audience', audience)
  const { value } = await ofetch<{ value: string }>(url.href, {
    headers: { Authorization: `Bearer ${requestToken}` },
    timeout: MINT_TIMEOUT_MS,
  })
  return value
}

function detectAgent(): { name: string, mint: (audience: string) => Promise<string> } | undefined {
  if (process.env.AMP_ORB) return { name: 'Amp', mint: mintAmpToken }
  const socket = process.env.CURSOR_AGENT_SOCKET
  if (socket) return { name: 'Cursor', mint: audience => mintCursorToken(socket, audience) }
  const { ACTIONS_ID_TOKEN_REQUEST_URL: requestUrl, ACTIONS_ID_TOKEN_REQUEST_TOKEN: requestToken } = process.env
  if (requestUrl && requestToken) return { name: 'GitHub Actions', mint: audience => mintGitHubToken(requestUrl, requestToken, audience) }
  if (process.env.PATH?.split(delimiter).some(dir => existsSync(join(dir, 'devin-oidc')))) return { name: 'Devin', mint: mintDevinToken }
}

type AgentConfig = Pick<ShelveConfig, 'url' | 'slug' | 'project' | 'defaultEnv' | 'envFileName' | 'autoUppercase'>

const logins = new Map<string, Promise<AgentLoginResponse | undefined>>()

/** Signs in to Shelve as the cloud agent the CLI runs in, so the agent needs no stored API key. */
export class AgentAuthService {

  /**
   * A short-lived, read-only API key for the config's project, or undefined outside a supported cloud agent
   * and on servers without agent login. Kept in memory and renewed before it expires.
   */
  static async getToken(config: AgentConfig): Promise<string | undefined> {
    const agent = detectAgent()
    if (!agent || !config.slug || !config.project) return undefined

    const id = JSON.stringify([config.url, config.slug, config.project])
    const current = await logins.get(id)
    if (current && Date.parse(current.expiresAt) - RENEW_BEFORE_MS > Date.now()) return current.key

    const login = this.login(agent, config)
    logins.set(id, login)
    login.catch(() => logins.delete(id))
    return (await login)?.key
  }

  /** The platform's identity token for the Shelve server at `url`, or undefined when there is none. */
  static async mintToken(url: string, agent = detectAgent()): Promise<string | undefined> {
    try {
      // The url can come from the repository. Naming its origin in the token makes the token useless on any other server.
      return await agent?.mint(new URL(url).origin)
    } catch (err) {
      debugLog(`Could not get an identity token from ${agent?.name}`, err)
    }
  }

  private static async login(
    agent: NonNullable<ReturnType<typeof detectAgent>>,
    config: AgentConfig,
  ): Promise<AgentLoginResponse | undefined> {
    const { url, slug, project } = config
    const { origin } = new URL(url)
    const token = await this.mintToken(url, agent)
    if (!token) return undefined

    try {
      const body: AgentLoginInput = { token, team: slug, project }
      return await ofetch<AgentLoginResponse>(`${url.replace(/\/+$/, '')}/api/auth/agent`, { method: 'POST', body })
    } catch (err) {
      const { status, data } = err instanceof FetchError ? err : {}
      // Older servers don't have the route.
      if (status === 404) return undefined

      const identity: string | undefined = data?.data?.identity
      const reason = data?.statusMessage ?? 'Could not reach Shelve'
      if (status === 403 && identity) {
        await AgentApprovalService.request(config, { token, identity })
        throw new CliError(
          `${reason.replace(/\.$/, '')}.`,
          'AGENT_NOT_TRUSTED',
          status,
          `A team admin can trust it for ${project} at ${origin}/${slug}/team/agents with this identity: ${identity}`,
          { identity },
        )
      }
      throw new CliError(`${agent.name} agent login failed: ${reason}`, status ? 'AUTH_REQUIRED' : 'FETCH_FAILED', status, 'Try again, or set SHELVE_TOKEN.')
    }
  }

}
