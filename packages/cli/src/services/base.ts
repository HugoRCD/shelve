import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { ofetch, type $Fetch, type FetchOptions } from 'ofetch'
import type { ShelveConfig, User } from '@types'
import { debugLog, isDebug } from '../constants'
import { askPassword, clearConfigCache, loadShelveConfig } from '../utils'
import { withSpinner } from '../utils/output'
import { getHttpStatus, toCliError } from './api-error'
import { ErrorService } from './error'
import { AgentApprovalService } from './agent-approval'
import { AgentAuthService } from './agent-auth'
import { CredentialsService } from './credentials'
import { loginWithDeviceFlow } from './device-auth'

type LoadingOptions = {
  recoverable?: (error: unknown) => boolean
}

export abstract class BaseService {

  protected static api: $Fetch
  // Identity (baseURL + token) the memoized `api` above was built from. Kept in the
  // same static slot as `api`, so each subclass rebuilds its own client instead of
  // reusing another package's instance/token during a monorepo fan-out.
  protected static apiIdentity: string

  protected static withLoading<T>(
    message: string,
    callback: () => Promise<T>,
    options?: LoadingOptions,
  ): Promise<T> {
    return withSpinner(message, callback, options)
  }

  static whoAmI(url: string, token: string): Promise<User> {
    return this.withLoading('Fetch user profile', () => {
      return ofetch(`${url}/api/user/me`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        onRequest({ request, options: reqOptions }) {
          logHttpRequest(reqOptions.method || 'GET', request.toString())
        },
        onResponse({ request, response, options: reqOptions }) {
          logHttpResponse(reqOptions.method || 'GET', request.toString(), response.status)
        },
      })
    })
  }

  static async getToken(
    returnUser: boolean = false,
    tokenFromFlag?: string,
    options?: { withToken?: boolean, noBrowser?: boolean },
  ): Promise<string | { user: User, token: string }> {
    const { url } = await loadShelveConfig()
    const sanitizedUrl = url.replace(/\/+$/, '')

    let token: string
    if (tokenFromFlag || process.env.SHELVE_TOKEN || options?.withToken) {
      token = await askPassword(
        `Please provide a valid API key (you can create one at ${sanitizedUrl}/user/api-keys)`,
        tokenFromFlag,
      )
    } else {
      token = await loginWithDeviceFlow(url, { noBrowser: options?.noBrowser })
    }

    const user = await this.whoAmI(url, token)

    // A url set by the repository (shelve.json) keeps its own token without
    // becoming the server every other repository talks to
    await CredentialsService.writeToken(
      url,
      token,
      { email: user.email, username: user.username },
      CredentialsService.isDefaultServer(url),
    )

    if (returnUser) return {
      user,
      token,
    }

    return token
  }

  protected static async getApi(): Promise<$Fetch> {
    const config = await loadShelveConfig()

    if (!config.token) await signInAsAgent(config)
    if (!config.token) {
      config.token = <string> await this.getToken()
      // getToken() writes the new token to the credentials store, but getDefaultConfig's
      // memo (config.ts) still holds the pre-login snapshot with token undefined — it's
      // the only reader of the credentials store and SHELVE_TOKEN. Without clearing it,
      // the next getApi() call rebuilds config from that stale entry, sees !config.token
      // again, and starts the login flow a second time.
      clearConfigCache()
    }

    const baseURL = `${config.url.replace(/\/+$/, '')}/api`
    const identity = `${baseURL}#${config.token}`

    if (this.api && this.apiIdentity === identity) return this.api

    this.apiIdentity = identity
    this.api = ofetch.create({
      baseURL,
      headers: {
        Authorization: `Bearer ${config.token}`,
        'User-Agent': `shelve-cli/${getCliVersion()} (${process.platform}; node-${process.versions.node})`,
      },
      onRequest({ request, options: reqOptions }) {
        logHttpRequest(reqOptions.method || 'GET', request.toString())
      },
      onResponse({ request, response, options: reqOptions }) {
        logHttpResponse(reqOptions.method || 'GET', request.toString(), response.status)
      },
      onResponseError: ErrorService.handleApiError,
    })
    return this.api
  }

  protected static async request<T>(endpoint: string, options?: FetchOptions<'json'>): Promise<T> {
    const api = await this.getApi()

    try {
      return await api<T>(endpoint, options)
    } catch (error) {
      if (getHttpStatus(error) === 401) AgentApprovalService.forget(await loadShelveConfig())
      throw toCliError(error)
    }
  }

}

/**
 * Fills in the config's token when the CLI runs in an agent: one a person approved, or a cloud agent its team trusts.
 *
 * @throws CliError with a link to approve when the agent has no access yet
 */
export async function signInAsAgent(config: ShelveConfig): Promise<void> {
  const token = await AgentApprovalService.getToken(config) ?? await AgentAuthService.getToken(config)
  if (!token) await AgentApprovalService.request(config)
  if (token) Object.assign(config, { token, keyless: true })
}

function logHttpRequest(method: string, url: string): void {
  if (!isDebug()) return
  debugLog(`HTTP ${method} ${sanitizeUrl(url)}`)
}

function logHttpResponse(method: string, url: string, status: number): void {
  if (!isDebug()) return
  debugLog(`HTTP ${method} ${sanitizeUrl(url)} → ${status}`)
}

function sanitizeUrl(url: string): string {
  return url.replace(/Bearer\s+[^\s]+/gi, 'Bearer ***')
}

let _cliVersion = ''
function getCliVersion(): string {
  if (_cliVersion) return _cliVersion
  try {
    const here = dirname(fileURLToPath(import.meta.url))
    const pkgPath = join(here, '..', '..', 'package.json')
    const { version } = JSON.parse(readFileSync(pkgPath, 'utf-8'))
    _cliVersion = version || 'unknown'
  } catch {
    _cliVersion = 'unknown'
  }
  return _cliVersion
}
