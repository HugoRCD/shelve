import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// File storage only: these tests must never touch the real OS keychain.
vi.mock('@napi-rs/keyring', () => {
  throw new Error('keyring unavailable in tests')
})

const ENV_KEYS = ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'PATH', 'SHELVE_TOKEN', 'SHELVE_URL', 'SHELVE_PROJECT', 'SHELVE_TEAM_SLUG', 'AMP_ORB', 'CURSOR_AGENT_SOCKET', 'ACTIONS_ID_TOKEN_REQUEST_URL', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'AI_AGENT', 'CI']

type Answer = { status: number, body: unknown }

let cwd: string
let sandbox: string
let savedEnv: Record<string, string | undefined>
let servers: Server[]
let base: string
let logins: Record<string, string>[]
/** What the fake Shelve server answers to an agent login. */
let answer: () => Answer
let asked: Record<string, any>[]
/** What it answers when the CLI asks for a link, and when it checks on one. */
let link: () => Answer
let poll: () => Answer

async function listen(handler: (path: string, body: string, headers: IncomingHttpHeaders) => Answer, socketPath?: string): Promise<Server> {
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk 
    })
    req.on('end', () => {
      const result = handler(req.url!, body, req.headers)
      res.writeHead(result.status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(result.body))
    })
  })
  await new Promise<void>(resolve => socketPath ? server.listen(socketPath, resolve) : server.listen(0, '127.0.0.1', resolve))
  servers.push(server)
  return server
}

/** A command on the PATH that records its arguments and prints a token. */
function install(name: string, token: string): void {
  mkdirSync(join(sandbox, 'bin'))
  writeFileSync(join(sandbox, 'bin', name), `#!/bin/sh\necho "$@" >> "${join(sandbox, `${name}.log`)}"\necho ${token}\n`)
  chmodSync(join(sandbox, 'bin', name), 0o755)
  process.env.PATH = `${join(sandbox, 'bin')}${delimiter}${process.env.PATH}`
}

function installAmp(): void {
  install('amp', 'amp-token')
  process.env.AMP_ORB = '1'
}

async function loadConfig(): Promise<{ token?: string, keyless?: boolean }> {
  const { loadShelveConfig } = await import('../src/utils/config')
  return loadShelveConfig(true)
}

const issued = (key: string, lifetimeMs = 3_600_000): Answer =>
  ({ status: 200, body: { key, expiresAt: new Date(Date.now() + lifetimeMs).toISOString() } })

beforeEach(async () => {
  cwd = process.cwd()
  savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]))
  for (const key of ENV_KEYS) if (key !== 'PATH') delete process.env[key]

  sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'shelve-agent-')))
  process.env.HOME = sandbox
  process.env.USERPROFILE = sandbox
  process.env.XDG_CONFIG_HOME = join(sandbox, '.config')

  servers = []
  logins = []
  asked = []
  link = (): Answer => ({ status: 404, body: {} })
  poll = (): Answer => ({ status: 200, body: { status: 'pending' } })
  answer = (): Answer => issued('agent-key')
  const server = await listen((path, body) => {
    if (path === '/api/auth/agent') {
      logins.push(JSON.parse(body))
      return answer()
    }
    if (path === '/api/auth/device') {
      asked.push(JSON.parse(body).agent)
      return link()
    }
    if (path === '/api/auth/device/token') return poll()
    return { status: 401, body: {} }
  })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  mkdirSync(join(sandbox, 'repo'))
  writeFileSync(join(sandbox, 'repo', 'package.json'), JSON.stringify({ name: 'repo' }))
  writeFileSync(join(sandbox, 'repo', 'shelve.json'), JSON.stringify({ project: 'app', slug: 'team', url: `${base}/` }))
  process.chdir(join(sandbox, 'repo'))
  vi.resetModules()
})

afterEach(() => {
  process.chdir(cwd)
  for (const server of servers) server.close()
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  rmSync(sandbox, { recursive: true, force: true })
})

describe('signing in as a cloud agent', () => {
  it('uses the orb identity in Amp, minted for the Shelve server only', async () => {
    installAmp()
    expect(await loadConfig()).toMatchObject({ token: 'agent-key', keyless: true })
    expect(logins).toEqual([{ token: 'amp-token', team: 'team', project: 'app' }])
    expect(readFileSync(join(sandbox, 'amp.log'), 'utf-8')).toContain(`--audience ${base} --subject-scope project`)
  })

  it('uses the agent socket in Cursor', async () => {
    const socketPath = join(sandbox, 'cursor.sock')
    const mints: unknown[] = []
    await listen((path, body) => {
      mints.push([path, JSON.parse(body)])
      return { status: 200, body: { token: 'cursor-token', expires_at: 0 } }
    }, socketPath)
    process.env.CURSOR_AGENT_SOCKET = socketPath

    expect(await loadConfig()).toMatchObject({ token: 'agent-key', keyless: true })
    expect(mints).toEqual([['/v1/tokens/oidc', { aud: base }]])
    expect(logins[0]).toMatchObject({ token: 'cursor-token' })
  })

  it('uses devin-oidc in Devin', async () => {
    install('devin-oidc', 'devin-token')
    expect(await loadConfig()).toMatchObject({ token: 'agent-key', keyless: true })
    expect(logins[0]).toMatchObject({ token: 'devin-token' })
    expect(readFileSync(join(sandbox, 'devin-oidc.log'), 'utf-8').trim()).toBe(`token --audience ${base}`)
  })

  it('uses the job identity in GitHub Actions', async () => {
    const mints: unknown[] = []
    const github = await listen((path, _body, headers) => {
      mints.push([path, headers.authorization])
      return { status: 200, body: { value: 'github-token' } }
    })
    process.env.ACTIONS_ID_TOKEN_REQUEST_URL = `http://127.0.0.1:${(github.address() as AddressInfo).port}/token?api-version=2.0`
    process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = 'request-token'

    expect(await loadConfig()).toMatchObject({ token: 'agent-key', keyless: true })
    expect(mints).toEqual([[`/token?api-version=2.0&audience=${encodeURIComponent(base)}`, 'Bearer request-token']])
    expect(logins[0]).toMatchObject({ token: 'github-token' })
  })

  it('prefers SHELVE_TOKEN', async () => {
    installAmp()
    process.env.SHELVE_TOKEN = 'env-token'
    const config = await loadConfig()
    expect(config.token).toBe('env-token')
    expect(config.keyless).toBeUndefined()
    expect(logins).toEqual([])
  })

  it('reuses the key until it is about to expire', async () => {
    installAmp()
    await loadConfig()
    await loadConfig()
    expect(logins).toHaveLength(1)

    vi.resetModules()
    answer = (): Answer => issued('short-key', 30_000)
    await loadConfig()
    answer = (): Answer => issued('renewed-key')
    expect(await loadConfig()).toMatchObject({ token: 'renewed-key' })
  })

  it('tells an untrusted agent its identity and where to trust it', async () => {
    installAmp()
    answer = (): Answer => ({ status: 403, body: { statusMessage: 'Agent not trusted', data: { identity: 'amp:user:u:project:p' } } })
    await expect(loadConfig()).rejects.toMatchObject({
      code: 'AGENT_NOT_TRUSTED',
      message: 'Agent not trusted.',
      hint: `A team admin can trust it for app at ${base}/team/team/agents with this identity: amp:user:u:project:p`,
    })
  })

  it('asks for an API key on servers without agent login', async () => {
    installAmp()
    answer = (): Answer => ({ status: 404, body: {} })
    process.env.AI_AGENT = 'amp'
    await expect(loadConfig()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })
  })
})
