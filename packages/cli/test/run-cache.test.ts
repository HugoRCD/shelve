import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const cli = fileURLToPath(new URL('../dist/index.mjs', import.meta.url))

let home: string
let server: Server
let url: string
/** What Shelve answers to every request. */
let status: number
let token: string

const cliEnv = (): NodeJS.ProcessEnv => ({ ...process.env, HOME: home, USERPROFILE: home, SHELVE_TOKEN: token, SHELVE_URL: url })

/**
 * Runs a command that prints API_URL, and returns what it printed along with the CLI's own errors.
 * The command gets a `--no-cache` of its own, which the CLI must leave alone.
 */
function run(...flags: string[]): Promise<{ code: number, stdout: string, stderr: string }> {
  const script = 'console.log(process.env.API_URL); setTimeout(() => {}, 300)'
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [cli, '--json', 'run', ...flags, '--env', 'development', '--', process.execPath, '-e', script, '--', '--no-cache'],
      {
        cwd: home,
        env: cliEnv(),
      },
      (error, stdout, stderr) => resolve({ code: error ? Number(error.code) : 0, stdout: stdout.trim(), stderr }),
    )
  })
}

const cachedFiles = (): string[] => {
  const dir = join(home, '.shelve', 'cache')
  return existsSync(dir) ? readdirSync(dir) : []
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'shelve-run-cache-'))
  writeFileSync(join(home, 'package.json'), JSON.stringify({ name: 'app' }))
  writeFileSync(join(home, 'shelve.json'), JSON.stringify({ project: 'app', slug: 'team' }))
  status = 200
  token = 'she_key'
  server = createServer((req, res) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    if (status !== 200) return res.end('{}')
    res.end(JSON.stringify(req.url!.includes('/variables/') ? [{ key: 'API_URL', value: 'from-shelve' }] : { id: 1, name: 'x' }))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterEach(() => {
  server.close()
  rmSync(home, { recursive: true, force: true })
})

describe('the cache of shelve run', () => {
  it.each([[401, 'AUTH_REQUIRED'], [403, 'FORBIDDEN']])('is deleted once Shelve refuses the key with %i', async (refusal, code) => {
    expect(await run()).toMatchObject({ code: 0, stdout: 'from-shelve' })
    expect(cachedFiles()).toHaveLength(1)

    status = refusal
    const refused = await run()
    expect(refused).toMatchObject({ code: 1, stdout: '' })
    expect(refused.stderr).toContain(code)
    expect(cachedFiles()).toEqual([])
    expect(await run('--offline')).toMatchObject({ code: 1, stdout: '' })
  }, 30_000)

  it('still starts the command when Shelve is down', async () => {
    await run()
    status = 503
    expect(await run()).toMatchObject({ code: 0, stdout: 'from-shelve' })
    expect(await run('--offline')).toMatchObject({ code: 0, stdout: 'from-shelve' })
  }, 30_000)

  it('still starts the command when Shelve cannot be reached', async () => {
    await run()
    await new Promise(resolve => server.close(resolve))
    expect(await run()).toMatchObject({ code: 0, stdout: 'from-shelve' })
  }, 30_000)

  it('is not a fallback with --cache-ttl 0', async () => {
    await run()
    status = 503
    expect(await run('--cache-ttl', '0')).toMatchObject({ code: 1, stdout: '' })
    expect(await run()).toMatchObject({ code: 0, stdout: 'from-shelve' })
  }, 30_000)

  it.each(['--no-cache', '--no-cache=true', '--noCache'])('is neither written nor read with %s', async (flag) => {
    expect(await run(flag)).toMatchObject({ code: 0, stdout: 'from-shelve' })
    expect(cachedFiles()).toEqual([])

    await run()
    status = 503
    expect(await run(flag)).toMatchObject({ code: 1, stdout: '' })
    expect(await run()).toMatchObject({ code: 0, stdout: 'from-shelve' })
  }, 30_000)

  it('of another key survives the refusal', async () => {
    await run()
    token = 'she_other'
    await run()
    expect(cachedFiles()).toHaveLength(2)

    status = 401
    expect(await run()).toMatchObject({ code: 1, stdout: '' })
    expect(await run('--offline')).toMatchObject({ code: 1, stdout: '' })
    token = 'she_key'
    expect(await run('--offline')).toMatchObject({ code: 0, stdout: 'from-shelve' })
  }, 30_000)

  it('is not used at all when --offline and --no-cache contradict each other', async () => {
    await run()
    const both = await run('--offline', '--no-cache')
    expect(both).toMatchObject({ code: 1, stdout: '' })
    expect(both.stderr).toContain('--no-cache')
  }, 30_000)

  it.each([[200, [], 1], [200, ['--no-cache'], 0], [401, [], 0]])('replaces the file older versions shared between keys when Shelve answers %i to %j', async (answer, flags, files) => {
    const id = createHash('sha256').update(`${url}|team|app|development`).digest('hex')
    const shared = join(home, '.shelve', 'cache', `${id}.cache`)
    mkdirSync(join(home, '.shelve', 'cache'), { recursive: true })
    writeFileSync(shared, 'secrets')

    status = answer
    await run(...flags)
    expect(existsSync(shared)).toBe(false)
    expect(cachedFiles()).toHaveLength(files)
  }, 30_000)

  it('says so when it cannot be deleted, and still refuses to start the command', async () => {
    await run()
    const file = join(home, '.shelve', 'cache', cachedFiles()[0]!)
    // A directory in its place can't be deleted as a file, even by root.
    rmSync(file)
    mkdirSync(file)

    status = 401
    const refused = await run()
    expect(refused).toMatchObject({ code: 1, stdout: '' })
    expect(refused.stderr).toContain('AUTH_REQUIRED')
    expect(refused.stderr).toContain(file)
  }, 30_000)

  it('comes back in watch mode once Shelve accepts the key again', async () => {
    const watcher = spawn(
      process.execPath,
      [cli, '--json', 'run', '--watch', '--env', 'development', '--', process.execPath, '-e', 'setInterval(() => {}, 1000)'],
      { cwd: home, env: cliEnv(), stdio: 'ignore' },
    )
    const exited = new Promise(resolve => watcher.once('exit', resolve))
    try {
      await expect.poll(cachedFiles, { timeout: 10_000 }).toHaveLength(1)
      // Lets the first poll succeed, so the variables are the same before and after the refusal.
      await new Promise(resolve => setTimeout(resolve, 1500))
      status = 403
      await expect.poll(cachedFiles, { timeout: 10_000 }).toEqual([])
      status = 200
      await expect.poll(cachedFiles, { timeout: 10_000 }).toHaveLength(1)
    } finally {
      watcher.kill('SIGTERM')
      await exited
    }
  }, 40_000)
})
