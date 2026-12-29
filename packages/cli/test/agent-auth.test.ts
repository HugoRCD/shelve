import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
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
/** The key each request for a link was sent with. */
let askedWith: (string | undefined)[]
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
  askedWith = []
  link = (): Answer => ({ status: 404, body: {} })
  poll = (): Answer => ({ status: 200, body: { status: 'pending' } })
  answer = (): Answer => issued('agent-key')
  const server = await listen((path, body, headers) => {
    if (path === '/api/auth/agent') {
      logins.push(JSON.parse(body))
      return answer()
    }
    if (path === '/api/auth/device') {
      asked.push(JSON.parse(body).agent)
      askedWith.push(headers.authorization)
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

describe('asking for approval', () => {
  const approved = (key: string): Answer =>
    ({ status: 200, body: { status: 'approved', access_token: key, expires_at: new Date(Date.now() + 86_400_000).toISOString() } })

  beforeEach(() => {
    process.env.AI_AGENT = 'my-agent'
    process.env.SHELVE_DEFAULT_ENV = 'development'
    process.env.SHELVE_URL = base
    link = (): Answer =>
      ({ status: 200, body: { device_code: `code-${asked.length}`, verification_uri: `https://shelve.test/${asked.length}`, number: 73 } })
  })

  afterEach(() => {
    delete process.env.SHELVE_DEFAULT_ENV
  })

  it('stops with a link and a number, then uses the approved key on the next runs', async () => {
    await expect(loadConfig()).rejects.toMatchObject({
      code: 'APPROVAL_REQUIRED',
      hint: expect.stringContaining('https://shelve.test/1 (number 73)'),
      context: { link: 'https://shelve.test/1', number: 73 },
    })
    expect(asked[0]).toMatchObject({ team: 'team', project: 'app', environment: 'development' })

    poll = (): Answer => approved('approved-key')
    expect(await loadConfig()).toMatchObject({ token: 'approved-key', keyless: true })
    // The server hands a key out once.
    poll = (): Answer => ({ status: 400, body: {} })
    vi.resetModules()
    expect(await loadConfig()).toMatchObject({ token: 'approved-key' })
    expect(asked).toHaveLength(1)
    expect(statSync(join(sandbox, '.config', '.shelve-agent.json')).mode & 0o777).toBe(0o600)
  })

  it('never asks a server that only the repository chose, which could pass on a link of its own', async () => {
    delete process.env.SHELVE_URL
    await expect(loadConfig()).rejects.toMatchObject({ code: 'UNKNOWN_SERVER', message: expect.stringContaining(base) })
    const services = await import('../src/services')
    const { loadShelveConfig } = await import('../src/utils/config')
    await expect(services.AgentApprovalService.requestSecrets(await loadShelveConfig(), ['STRIPE_KEY'])).rejects.toMatchObject({ code: 'UNKNOWN_SERVER' })
    expect(asked).toEqual([])
  })

  it('asks again for another environment, and once the link has expired', async () => {
    await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' })
    process.env.SHELVE_DEFAULT_ENV = 'staging'
    vi.resetModules()
    await expect(loadConfig()).rejects.toMatchObject({ context: { link: 'https://shelve.test/2' } })
    expect(asked[1]).toMatchObject({ environment: 'staging' })

    poll = (): Answer => ({ status: 400, body: {} })
    await expect(loadConfig()).rejects.toMatchObject({ context: { link: 'https://shelve.test/3' } })
  })

  it('says so when the user refuses', async () => {
    await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' })
    poll = (): Answer => ({ status: 403, body: {} })
    await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_DENIED' })
  })

  it('drops a key the server revoked', async () => {
    await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' })
    poll = (): Answer => approved('revoked-key')
    await loadConfig()
    const services = await import('../src/services')
    await expect(services.EnvironmentService.getEnvironment('team', 'development')).rejects.toMatchObject({ status: 401 })
    await expect(loadConfig()).rejects.toMatchObject({ context: { link: 'https://shelve.test/2' } })
  })

  it('sends the identity of a cloud agent that isn\'t trusted yet, so it can be trusted from the link', async () => {
    installAmp()
    answer = (): Answer => ({ status: 403, body: { statusMessage: 'Agent not trusted', data: { identity: 'amp:user:u:project:p' } } })
    await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED', context: { identity: 'amp:user:u:project:p' } })
    expect(asked[0]).toMatchObject({ token: 'amp-token' })
  })

  it('asks for an API key when no environment is set, and on older servers', async () => {
    delete process.env.SHELVE_DEFAULT_ENV
    await expect(loadConfig()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })

    process.env.SHELVE_DEFAULT_ENV = 'development'
    vi.resetModules()
    link = (): Answer => ({ status: 200, body: { device_code: 'c', user_code: 'AAAA-BBBB', verification_uri: 'https://shelve.test' } })
    await expect(loadConfig()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })
  })

  it('sends the names in the example file that the environment lacks, and never a value', async () => {
    writeFileSync('.env.example', '# Payments\nSTRIPE_KEY=sk_example\nopenai_key=\nCI_ONLY=\n')
    process.env.CI_ONLY = 'set'
    try {
      await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' })
    } finally {
      delete process.env.CI_ONLY
    }
    expect(asked[0]!.secrets).toEqual(['STRIPE_KEY', 'OPENAI_KEY'])
    expect(JSON.stringify(asked[0])).not.toContain('sk_example')
  })

  it('asks for named secrets without touching the access the agent has', async () => {
    await expect(loadConfig()).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' })
    poll = (): Answer => approved('first-key')
    const config = await loadConfig()
    const services = await import('../src/services')
    const ask = (names: string[]): Promise<void> => services.AgentApprovalService.requestSecrets(config as any, names)

    poll = (): Answer => ({ status: 200, body: { status: 'pending' } })
    await expect(ask(['STRIPE_KEY'])).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED', context: { link: 'https://shelve.test/2', number: 73 } })
    expect(asked[1]!.secrets).toEqual(['STRIPE_KEY'])
    // The new key replaces the current one, so the server must know what that one reads.
    expect(askedWith).toEqual([undefined, 'Bearer first-key'])
    expect(await loadConfig()).toMatchObject({ token: 'first-key' })

    poll = (): Answer => ({ status: 403, body: {} })
    await expect(ask(['STRIPE_KEY'])).rejects.toMatchObject({ code: 'APPROVAL_DENIED' })
    expect(await loadConfig()).toMatchObject({ token: 'first-key' })

    await expect(ask(['STRIPE_KEY'])).rejects.toMatchObject({ context: { link: 'https://shelve.test/3' } })
    poll = (): Answer => approved('second-key')
    await ask(['STRIPE_KEY'])
    expect(asked).toHaveLength(3)
    expect(await loadConfig()).toMatchObject({ token: 'second-key' })
  })

  it('refuses a value passed as a name before it leaves the machine', async () => {
    const services = await import('../src/services')
    const { loadShelveConfig } = await import('../src/utils/config')
    const refusal = services.AgentApprovalService.requestSecrets(await loadShelveConfig(), ['STRIPE_KEY=sk_live_1'])
    await expect(refusal).rejects.toMatchObject({ code: 'INVALID_INPUT', message: expect.not.stringContaining('sk_live_1') })
    expect(asked).toEqual([])
  })
})
