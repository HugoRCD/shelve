import { debugLog, isDebug } from '../constants'
import { ShelveApiError } from './api-error'

const ERROR_MESSAGES: Record<number, string> = {
  401: 'Authentication failed — run `shelve login` or check your API key',
  403: 'Access denied — your API key cannot access this resource',
  404: 'Not found — check your team slug and project name in shelve.json',
  500: 'Shelve server error — try again later',
}

export class ErrorService {

  static handleApiError = (ctx: { response: Response & { _data?: { statusMessage?: string } } }): void => {
    const { status } = ctx.response
    // A refusal can have a reason the user can act on, such as a member changing a value that's already set.
    const reason = status === 403 ? ctx.response._data?.statusMessage : undefined
    const message = reason
      ? `Access denied — ${reason}`
      : ERROR_MESSAGES[status] ?? (ctx.response.statusText || `Request failed (${status})`)

    if (isDebug()) {
      debugLog('API error', { status, url: ctx.response.url })
    }

    throw new ShelveApiError(message, status)
  }

}
