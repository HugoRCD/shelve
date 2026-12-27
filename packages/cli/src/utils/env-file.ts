import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseEnvFile } from '@utils'
import type { ShelveConfig } from '@types'
import { CliError } from '../services/api-error'

/** Names a .env line can hold; anything else could break the line it is written on */
export const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * Resolves envFileName, which can come from a cloned repository's shelve.json,
 * inside the project directory (the command's working directory). Absolute paths,
 * `..` and symlinks leading out of it are refused, so pull can't overwrite, and
 * push can't upload, a file elsewhere on the machine.
 *
 * @param envFileName - The configured env file name
 * @returns The path to read or write, inside the project directory
 */
export function resolveEnvFilePath(envFileName: string): string {
  const root = realpathSync(process.cwd())
  const path = resolve(root, envFileName)
  // Follow symlinks: the file itself when it exists, else the directory it would go in
  const realPath = existsSync(path)
    ? realpathSync(path)
    : existsSync(dirname(path)) ? join(realpathSync(dirname(path)), basename(path)) : path
  const fromRoot = relative(root, realPath)

  if (isAbsolute(envFileName) || isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith(`..${sep}`)) {
    throw new CliError(
      `envFileName "${envFileName}" points outside the project directory (${root}).`,
      'INVALID_INPUT',
      undefined,
      'Set envFileName in shelve.json to a file inside the project, such as ".env".',
    )
  }
  return path
}

/**
 * The names the app needs, from the project's committed example file (`.env.example`), as Shelve stores them.
 * Leaves out names the environment already sets, and never returns a value from the file.
 * Empty when there is no such file inside the project directory.
 */
export function readExampleNames({ envFileName, autoUppercase }: Pick<ShelveConfig, 'envFileName' | 'autoUppercase'>): string[] {
  let content: string
  try {
    content = readFileSync(resolveEnvFilePath(`${envFileName}.example`), 'utf-8')
  } catch {
    return []
  }
  const names = parseEnvFile(content)
    .filter(({ key }) => process.env[key] === undefined)
    .map(({ key }) => autoUppercase ? key.toUpperCase() : key)
  return [...new Set(names)]
}
