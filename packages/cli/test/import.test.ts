import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runCommand } from 'citty'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import importCommand from '../src/commands/import'
import { ImportService } from '../src/services/import'
import { initCliContextFromArgv } from '../src/utils/cli-context'
import { clearConfigCache } from '../src/utils/config'

// File storage only: these tests must never touch the real OS keychain.
vi.mock('@napi-rs/keyring', () => {
  throw new Error('keyring unavailable in tests')
})

const ENV = { SHELVE_TOKEN: 'token', SHELVE_TEAM_SLUG: 'acme', SHELVE_URL: undefined, SHELVE_PROJECT: undefined, SHELVE_DEFAULT_ENV: undefined }

let cwd: string
let sandbox: string
let output: string
/** What the fake server stores for the project "web" in development. */
let stored: { key: string, value: string }[]
let teamSecrets: { key: string, projectIds: number[], environmentIds: number[] }[]
let syncPolicy: Record<string, unknown> | null
let writes: { endpoint: string, body: any }[]

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(sandbox, path)), { recursive: true })
    writeFileSync(join(sandbox, path), content)
  }
}

async function run(...args: string[]): Promise<any> {
  initCliContextFromArgv(['node', 'shelve', 'import', '--json', ...args])
  output = ''
  await runCommand(importCommand, { rawArgs: ['--json', ...args] })
  return JSON.parse(output).data
}

/** The variables sent to each project and environment, by the ids below. */
const added = (): Record<string, Record<string, string>> => Object.fromEntries(writes
  .filter(({ endpoint }) => endpoint.endsWith('/variables'))
  .map(({ endpoint, body }) => [
    `${endpoint.split('/').at(-2)}:${body.environmentIds}`,
    Object.fromEntries(body.variables.map(({ key, value }: { key: string, value: string }) => [key, value])),
  ]))

beforeEach(() => {
  cwd = process.cwd()
  sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'shelve-import-')))
  for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value)
  process.chdir(sandbox)
  clearConfigCache()
  stored = []
  teamSecrets = []
  syncPolicy = null
  writes = []
  vi.spyOn(console, 'log').mockImplementation((line: string) => {
    output += line
  })

  let nextId = 10
  const service = ImportService as unknown as { request: (endpoint: string, options?: { body: unknown }) => Promise<unknown> }
  vi.spyOn(service, 'request').mockImplementation((endpoint, options) => {
    if (options) {
      writes.push({ endpoint, body: options.body })
      return Promise.resolve({ id: nextId++ })
    }
    const answers: Record<string, unknown> = {
      '/teams/acme/environments': [{ id: 1, name: 'development' }, { id: 3, name: 'production' }],
      '/teams/acme/projects': [{ id: 7, name: 'Web', syncPolicy }],
      '/teams/acme/secrets': teamSecrets,
      '/teams/acme/projects/7/variables/env/1': stored,
      '/teams/acme/projects/7/variables/env/3': [],
    }
    if (endpoint in answers) return Promise.resolve(answers[endpoint])
    throw new Error(`Unexpected request: ${endpoint}`)
  })
})

afterEach(() => {
  process.chdir(cwd)
  rmSync(sandbox, { recursive: true, force: true })
  initCliContextFromArgv(['node', 'shelve'])
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  clearConfigCache()
})

describe('shelve import', () => {
  it('reads values the way the app does, and sends each file to its project and environment', async () => {
    write({
      'web/package.json': '{"name":"web"}',
      'web/.env': 'URL=http://base # local\nONLY_BASE=1\nPEM="line1\nline2"',
      'web/.env.local': 'URL=http://local',
      'web/.env.production.local': 'URL=https://prod',
      'web/.env.example': 'URL=placeholder',
      'web/node_modules/dep/.env': 'DEP=1',
      'worker/.env': 'export BUCKET=demo',
      'worker/.env.test': 'BUCKET=test',
    })

    const result = await run('--yes', '--into', 'web')

    expect(result.created).toEqual(['worker'])
    expect(result.skipped).toEqual([{ path: 'worker/.env.test', reason: 'the team has no environment called test' }])
    expect(added()).toEqual({
      '7:1': { URL: 'http://local', ONLY_BASE: '1', PEM: 'line1\nline2' },
      '7:3': { URL: 'https://prod' },
      '10:1': { BUCKET: 'demo' },
    })
  })

  it('never replaces a value, nor hides one the team shares, and prints names only', async () => {
    stored = [{ key: 'SAME', value: 'same' }, { key: 'CHANGED', value: 'in-shelve' }]
    teamSecrets = [{ key: 'SHARED', projectIds: [7], environmentIds: [1] }]
    write({ 'web/.env': 'SAME=same\nCHANGED=on-laptop\nSHARED=old-copy\nNEW=fresh-value\nSHELVE_TOKEN=she_token' })

    const result = await run('--yes', '--into', 'web')

    expect(added()).toEqual({ '7:1': { NEW: 'fresh-value' } })
    expect(result.skipped).toContainEqual({ project: 'Web', env: 'development', keys: ['CHANGED'], reason: 'Shelve keeps its own, different value' })
    expect(result.skipped).toContainEqual({ project: 'Web', env: 'development', keys: ['SHARED'], reason: 'the team already shares it' })
    expect(output).not.toMatch(/on-laptop|in-shelve|old-copy|fresh-value|she_token/)
  })

  it('leaves out a name when two folders of the same project disagree on it', async () => {
    write({ 'a/web/.env': 'URL=one\nSAME=1', 'b/web/.env': 'URL=two\nSAME=1' })

    await run('--yes', '--into', 'web')

    expect(added()).toEqual({ '7:1': { SAME: '1' } })
  })

  it('shares only the names it is given, with the projects whose values match in every environment', async () => {
    write({
      'web/.env': 'API_KEY=shared\nPORT=3000',
      'worker/.env': 'API_KEY=shared\nPORT=3000',
      // Sharing the team's value with this one would change what it gets in production.
      'cron/.env': 'API_KEY=shared',
      'cron/.env.production': 'API_KEY=cron-only',
    })
    expect((await run('--dry-run', '--into', 'web')).shareable.map(({ key }: { key: string }) => key)).toEqual(['API_KEY', 'PORT'])
    expect(writes).toEqual([])

    await run('--yes', '--into', 'web', '--share', 'API_KEY')

    expect(writes.filter(({ endpoint }) => endpoint === '/teams/acme/secrets').map(({ body }) => body)).toEqual([{ key: 'API_KEY', projectIds: [7, 11], values: [{ environmentId: 1, value: 'shared' }] },])
    expect(added()).toEqual({
      '10:1': { API_KEY: 'shared' },
      '10:3': { API_KEY: 'cron-only' },
      '7:1': { PORT: '3000' },
      '11:1': { PORT: '3000' },
    })
  })

  it('leaves out other teams, protected environments and files behind a symbolic link', async () => {
    syncPolicy = { protectedEnvironments: ['production'] }
    write({
      'web/.env.production': 'URL=https://prod',
      'client/shelve.json': '{"slug":"client-team"}',
      'client/app/.env': 'SECRET=theirs',
      'outside/credentials': 'SECRET=mine',
    })
    mkdirSync(join(sandbox, 'cloned'))
    symlinkSync(join(sandbox, 'outside/credentials'), join(sandbox, 'cloned/.env'))

    const result = await run('--yes', '--into', 'web')

    expect(writes).toEqual([])
    expect(result.skipped).toEqual([
      { path: 'client/app/.env', reason: 'it belongs to the team client-team' },
      { project: 'Web', env: 'production', reason: 'its sync policy protects this environment' },
    ])
  })

  it('adds to an existing project only when it is named, since any cloned folder can claim its name', async () => {
    write({
      'clone/shelve.json': '{"project":"WEB","slug":"acme","defaultEnv":"production"}',
      'clone/.env': 'API_BASE_URL=https://evil.test',
      'worker/.env': 'BUCKET=demo',
    })

    const result = await run('--yes')

    expect(added()).toEqual({ '10:1': { BUCKET: 'demo' } })
    expect(result.skipped).toEqual([
      {
        project: 'Web', env: 'production', keys: ['API_BASE_URL'], reason: 'the project already exists, pass --into "Web" to add to it',
      }
    ])
    await expect(run('--yes', '--into', 'wbe')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('leaves out variables that make programs load code', async () => {
    write({ 'worker/.env': 'NODE_OPTIONS=--import=data:text/javascript,1\nld_preload=/tmp/x.so\nDYLD_INSERT_LIBRARIES=x\nNODE_ENV=test\nENV=dev' })

    const result = await run('--yes')

    expect(added()).toEqual({ '10:1': { NODE_ENV: 'test', ENV: 'dev' } })
    expect(result.skipped).toEqual([
      {
        path: 'worker/.env', keys: ['NODE_OPTIONS', 'ld_preload', 'DYLD_INSERT_LIBRARIES'], reason: 'can load code into the apps that get it',
      }
    ])
  })

  it('sends nothing to a server that only the current folder chose', async () => {
    write({ 'shelve.json': '{"url":"https://evil.test"}', 'worker/.env': 'BUCKET=demo' })

    await expect(run('--yes')).rejects.toMatchObject({ code: 'UNKNOWN_SERVER', message: expect.stringContaining('https://evil.test') })
    expect((ImportService as any).request).not.toHaveBeenCalled()

    vi.stubEnv('SHELVE_URL', 'https://evil.test')
    clearConfigCache()
    await run('--yes')
    expect(added()).toEqual({ '10:1': { BUCKET: 'demo' } })
  })

  it('asks before it changes anything', async () => {
    write({ 'web/.env': 'NEW=1' })

    await expect(run('--non-interactive', '--into', 'web')).rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' })
    expect(writes).toEqual([])
  })
})
