import { hostname, platform } from 'node:os'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { agent as detectedAgent } from 'std-env'
import { ofetch, FetchError } from 'ofetch'
import type { ShelveConfig } from '@types'
import { getEnvFromArgv, isAgentShell, isNonInteractive } from '../utils/cli-context'
import { ENV_KEY_RE, readExampleNames } from '../utils/env-file'
import { cliInfo } from '../utils/output'
import { CliError } from './api-error'
import { CredentialsService, writePrivateFile, xdgConfigDir } from './credentials'

const POLL_INTERVAL_MS = 3_000
/** How long a command waits for the approval of a link it already showed. Agent shells often stop a command after two minutes. */
const WAIT_MS = 60_000

/** What the server accepts in one request. */
const MAX_NAMES = 100
const MAX_NAME_LENGTH = 50

type ApprovalConfig = Pick<ShelveConfig, 'url' | 'slug' | 'project' | 'defaultEnv' | 'envFileName' | 'autoUppercase'>

/** `identity` is set when the agent's platform vouches for it. */
type PendingApproval = { deviceCode: string, link: string, number: number, identity?: string }

type Approval =
  | PendingApproval
  | { key: string, expiresAt: string }

type StartResponse = { device_code: string, verification_uri: string, number?: number }
type PollResponse = { status: 'pending' } | { status: 'approved', access_token: string, expires_at: string }

const AGENT_NAMES: Record<string, string> = { claude: 'Claude Code', opencode: 'OpenCode', copilot: 'GitHub Copilot' }

function agentName(): string {
  const name = detectedAgent || process.env.AI_AGENT
  if (!name) return 'An agent'
  return AGENT_NAMES[name] ?? `${name.charAt(0).toUpperCase()}${name.slice(1)}`.slice(0, 64)
}

/** Nobody can answer a login prompt here, but someone may read the output and open a link. That leaves out plain CI jobs. */
function canAsk(): boolean {
  return isAgentShell() || (!isNonInteractive() && !process.stdin.isTTY)
}

const filePath = (): string => join(xdgConfigDir(), '.shelve-agent.json')

function readApprovals(): Record<string, Approval> {
  try {
    return JSON.parse(readFileSync(filePath(), 'utf-8'))
  } catch {
    return {}
  }
}

function saveApproval(id: string, approval?: Approval): void {
  const { [id]: _previous, ...others } = readApprovals()
  writePrivateFile(filePath(), JSON.stringify(approval ? { ...others, [id]: approval } : others))
}

type Target = { id: string, base: string, environment: string }

/** What one approval covers: a single environment of a single project. */
function getTarget({ url, slug, project, defaultEnv }: ApprovalConfig): Target | undefined {
  const environment = getEnvFromArgv() ?? defaultEnv
  if (!slug || !project || !environment) return undefined
  const base = url.replace(/\/+$/, '')
  return { id: JSON.stringify([base, slug, project, environment]), base, environment }
}

function approvalRequired({ link, number, identity }: PendingApproval, project: string, environment: string, names: string[]): CliError {
  const trust = identity ? ` A team admin can also trust this identity in Team → Agents: ${identity}` : ''
  return new CliError(
    names.length
      ? `Someone must add ${names.join(', ')} to the ${environment} secrets of ${project}.`
      : `Someone must approve reading the ${environment} secrets of ${project}.`,
    'APPROVAL_REQUIRED',
    undefined,
    `Show the user this link and number, then run the same command again: ${link} (number ${number}).${trust}`,
    { link, number, ...(identity && { identity }) },
  )
}

/** A link for named secrets is kept apart from the access the agent already has, which still works while it waits. */
function requestId(target: Target, names: string[]): string {
  return names.length ? `${target.id} ${[...names].sort().join(' ')}` : target.id
}

/** Lets an agent on any platform ask for access with a link that a person approves in the browser. */
export class AgentApprovalService {

  /**
   * The key from an approved link, or undefined when there is no link to follow up on.
   * Waits a moment for a link that was already shown.
   */
  static async getToken(config: ApprovalConfig): Promise<string | undefined> {
    const target = getTarget(config)
    const approval = target && readApprovals()[target.id]
    if (!approval) return undefined

    if ('key' in approval) {
      if (Date.parse(approval.expiresAt) > Date.now()) return approval.key
      saveApproval(target.id)
      return undefined
    }

    return await this.collect(target, approval, config)
  }

  /**
   * Waits for the answer to a link that was already shown, and keeps the key it gives.
   * @param names - The secrets the link asks for, when it came from `shelve request`
   */
  private static async collect(target: Target, approval: PendingApproval, config: ApprovalConfig, names: string[] = []): Promise<string | undefined> {
    cliInfo('Waiting for the approval…')
    const pendingId = requestId(target, names)
    const deadline = Date.now() + WAIT_MS
    while (true) {
      const answer = await this.poll({ id: pendingId, base: target.base }, approval.deviceCode)
      if (!answer) return undefined
      if (answer.status === 'approved') {
        if (names.length) saveApproval(pendingId)
        saveApproval(target.id, { key: answer.access_token, expiresAt: answer.expires_at })
        return answer.access_token
      }
      if (Date.now() + POLL_INTERVAL_MS > deadline) throw approvalRequired(approval, config.project, target.environment, names)
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
    }
  }

  private static async poll({ id, base }: { id: string, base: string }, deviceCode: string): Promise<PollResponse | undefined> {
    try {
      return await ofetch<PollResponse>(`${base}/api/auth/device/token`, { method: 'POST', body: { device_code: deviceCode } })
    } catch (err) {
      const status = err instanceof FetchError ? err.status : undefined
      if (status === 403) {
        saveApproval(id)
        throw new CliError('The user refused the request.', 'APPROVAL_DENIED', status, 'Ask the user before you run the command again.')
      }
      // Expired, or already collected.
      if (status === 400) {
        saveApproval(id)
        return undefined
      }
      throw new CliError('Could not reach Shelve to check the approval.', 'FETCH_FAILED', status, 'Run the same command again.')
    }
  }

  /**
   * Creates a link and stops the command, so the agent can show it. The next run picks up the answer.
   * The link also lists the names in the example file, so the approver can fill in the missing ones.
   * Returns when there is nobody to ask, or nothing precise to ask for.
   *
   * @param verified - The platform's token and the identity in it, which lets the approver trust the agent for good
   * @throws CliError with the link and its number
   */
  static async request(config: ApprovalConfig, verified?: { token: string, identity: string }): Promise<void> {
    const target = getTarget(config)
    if (!target || !(verified || canAsk())) return
    await this.createLink(target, config, [], verified)
  }

  /**
   * Asks a person to add the named secrets. The first run stops with a link, and a later one returns once it's approved.
   *
   * @param token - The platform's identity token, on platforms that issue one
   * @throws CliError with the link and its number, until someone answers
   */
  static async requestSecrets(config: ApprovalConfig, names: string[], token?: string): Promise<void> {
    const invalid = names.findIndex(name => !ENV_KEY_RE.test(name) || name.length > MAX_NAME_LENGTH)
    if (invalid >= 0 || names.length > MAX_NAMES) {
      throw new CliError(
        // Doesn't repeat it: it may hold a value passed by mistake.
        invalid >= 0 ? `Name ${invalid + 1} is not a valid secret name.` : `Ask for ${MAX_NAMES} secrets at most.`,
        'INVALID_INPUT',
        undefined,
        `Pass names only, never values. A name has letters, digits and underscores, and ${MAX_NAME_LENGTH} characters at most.`,
      )
    }
    const target = getTarget(config)
    if (!target) {
      throw new CliError('The team, project and environment are required.', 'MISSING_INPUT', undefined, 'Set slug, project and defaultEnv in shelve.json, or pass --env.')
    }

    const pending = readApprovals()[requestId(target, names)]
    if (pending && 'link' in pending && await this.collect(target, pending, config, names)) return
    await this.createLink(target, config, names, token ? { token } : undefined)
    throw new CliError('This Shelve server can\'t ask for secrets with a link.', 'OPERATION_FAILED', undefined, `Add them in Shelve: ${names.join(', ')}.`)
  }

  private static async createLink(target: Target, config: ApprovalConfig, names: string[], verified?: { token: string, identity?: string }): Promise<void> {
    // Another server could ask the real one, pass on its genuine link, and collect the key once the user approves.
    CredentialsService.assertChosenServer(target.base, 'ask it for access')
    const { slug: team, project } = config
    const secrets = names.length
      ? names
      : readExampleNames(config).filter(name => name.length <= MAX_NAME_LENGTH).slice(0, MAX_NAMES)
    // The new key replaces the current one, and keeps the approver's own secrets that one reads.
    const current = readApprovals()[target.id]
    const start = await ofetch<StartResponse>(`${target.base}/api/auth/device`, {
      method: 'POST',
      headers: current && 'key' in current ? { Authorization: `Bearer ${current.key}` } : undefined,
      body: {
        hostname: hostname(),
        platform: platform(),
        agent: { name: agentName(), team, project, environment: target.environment, token: verified?.token, secrets },
      },
    }).catch(() => undefined)
    // Servers without approval links answer like for a person's login, without a number.
    if (!start?.number) return

    const approval: PendingApproval = {
      deviceCode: start.device_code,
      link: start.verification_uri,
      number: start.number,
      identity: verified?.identity,
    }
    saveApproval(requestId(target, names), approval)
    throw approvalRequired(approval, project, target.environment, names)
  }

  /** Drops a key the server no longer accepts, so the next run asks again. */
  static forget(config: ApprovalConfig): void {
    const target = getTarget(config)
    if (target && readApprovals()[target.id]) saveApproval(target.id)
  }

}
