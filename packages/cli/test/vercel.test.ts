import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@vercel/oidc', () => ({
  getVercelOidcToken: ({ audience }: { audience: string }): Promise<string> => Promise.resolve(`token for ${audience}`),
}))

type Answer = { status: number, body: unknown }

let server: Server
let base: string
let logins: Record<string, string>[]
let login: () => Answer
let variables: { key: string, value: string }[]

const issued = (lifetimeMs: number): Answer =>
  ({ status: 200, body: { key: `key-${logins.length}`, expiresAt: new Date(Date.now() + lifetimeMs).toISOString() } })

beforeEach(async () => {
  logins = []
  login = (): Answer => issued(3_600_000)
  variables = [{ key: 'STRIPE_KEY', value: 'sk_test_1' }]
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      const answers: Record<string, () => Answer> = {
        '/api/auth/agent': () => {
          logins.push(JSON.parse(body))
          return login()
        },
        '/api/teams/acme/projects/name/My%20App': () => ({ status: 200, body: { id: 7 } }),
        '/api/teams/acme/environments/preview': () => ({ status: 200, body: { id: 9 } }),
        '/api/teams/acme/projects/7/variables/env/9?shared=true': () => ({ status: 200, body: variables }),
      }
      const signedIn = req.url === '/api/auth/agent' || req.headers.authorization === `Bearer key-${logins.length}`
      const { status, body: answer } = signedIn ? answers[req.url!]?.() ?? { status: 404, body: {} } : { status: 401, body: {} }
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(answer))
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  vi.resetModules()
})

afterEach(() => {
  server.close()
})

async function read(): Promise<Record<string, string>> {
  const { getSecrets } = await import('../src/vercel')
  return getSecrets({ team: 'acme', project: 'My App', environment: 'preview', url: `${base}/` })
}

describe('getSecrets', () => {
  it('signs in as the Vercel project, with a token minted for the Shelve server only', async () => {
    expect(await read()).toEqual({ STRIPE_KEY: 'sk_test_1' })
    expect(logins).toEqual([{ token: `token for ${base}`, team: 'acme', project: 'My App' }])
  })

  it('reads fresh values with one sign-in, even when calls overlap', async () => {
    await Promise.all([read(), read()])
    variables = [{ key: 'STRIPE_KEY', value: 'sk_test_2' }]
    expect(await read()).toEqual({ STRIPE_KEY: 'sk_test_2' })
    expect(logins).toHaveLength(1)
  })

  it('signs in again when the key is about to expire', async () => {
    login = (): Answer => issued(30_000)
    await read()
    await read()
    expect(logins).toHaveLength(2)
  })

  it('signs in again after its key was revoked', async () => {
    await read()
    logins.push({})
    await expect(read()).rejects.toThrow('401')
    expect(await read()).toEqual({ STRIPE_KEY: 'sk_test_1' })
  })

  it('names the identity to trust, and works once it is trusted', async () => {
    login = (): Answer => ({ status: 403, body: { statusMessage: 'Agent not trusted', data: { identity: 'vercel:owner:o:project:p:environment:preview' } } })
    await expect(read()).rejects.toThrow('Agent not trusted. A team admin can trust this identity in Team → Agents: vercel:owner:o:project:p:environment:preview')
    login = (): Answer => issued(3_600_000)
    expect(await read()).toEqual({ STRIPE_KEY: 'sk_test_1' })
  })
})
