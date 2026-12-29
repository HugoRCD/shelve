import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'

const cli = fileURLToPath(new URL('../dist/index.mjs', import.meta.url))

it('run gives the command the secrets, shared ones included, without the API key that read them', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'shelve-run-env-'))
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json')
    const variables = req.url!.includes('/variables/')
    const shared = req.url!.endsWith('?shared=true') ? [{ key: 'TEAM_KEY', value: 'from-team', sharedBy: 'team' }] : []
    res.end(JSON.stringify(variables ? [{ key: 'API_URL', value: 'from-shelve' }, ...shared] : { id: 1, name: 'x' }))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'app' }))
  writeFileSync(join(cwd, 'shelve.json'), JSON.stringify({ project: 'app', slug: 'team' }))

  try {
    const script = 'console.log(JSON.stringify([process.env.API_URL, process.env.TEAM_KEY, process.env.KEPT, process.env.SHELVE_TOKEN ?? null]))'
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [cli, '--quiet', 'run', '--no-cache', '--env', 'development', '--', process.execPath, '-e', script],
      {
        cwd,
        env: { ...process.env, HOME: cwd, KEPT: 'kept', SHELVE_TOKEN: 'she_secret', SHELVE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` },
      },
    )
    expect(JSON.parse(stdout.trim().split('\n').at(-1)!)).toEqual(['from-shelve', 'from-team', 'kept', null])
  } finally {
    server.close()
    rmSync(cwd, { recursive: true, force: true })
  }
})
