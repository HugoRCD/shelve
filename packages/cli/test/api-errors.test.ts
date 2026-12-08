import { describe, expect, it } from 'vitest'
import { ErrorService } from '../src/services/error'

// ofetch parses the body into `_data` before it calls `onResponseError`.
const fail = (status: number, data?: { statusMessage?: string }) =>
  (): void => ErrorService.handleApiError({ response: Object.assign(new Response(null, { status }), { _data: data }) })

describe('API errors', () => {
  it('shows the reason the server gives for a refusal', () => {
    expect(fail(403, { statusMessage: 'Only team admins can change existing values: API_KEY' }))
      .toThrow('Access denied — Only team admins can change existing values: API_KEY')
  })

  it('keeps the generic message when there is no reason, and for other statuses', () => {
    expect(fail(403)).toThrow('Access denied — your API key cannot access this resource')
    expect(fail(401, { statusMessage: 'Unauthorized' })).toThrow('run `shelve login`')
  })
})
