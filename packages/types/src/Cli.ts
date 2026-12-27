import type { EnvVar, EnvVarExport } from './Variables'
import type { Environment } from './Environment'
import type { Project } from './Project'
import type { ResolvedSyncPolicy, ShelveSyncConfig } from './Sync'

export const SHELVE_JSON_SCHEMA = 'https://raw.githubusercontent.com/HugoRCD/shelve/main/packages/types/schema.json'
export const DEFAULT_URL = 'https://app.shelve.cloud'

export type ShelveConfig = {
  /**
   * The project name
   *
   * @default process.env.SHELVE_PROJECT || nearest package.json name
   * */
  project: string
  /**
   * Whether `project` was explicitly configured (config file or SHELVE_PROJECT)
   * rather than inferred from the nearest package.json name
   * */
  projectFromConfig: boolean
  /**
   * The team slug, you can find it your team's settings page
   *
   * @default process.env.SHELVE_TEAM_SLUG
   */
  slug: string
  /**
   * The token to authenticate with Shelve created using the app (https://app.shelve.cloud/user/api-keys) or your own Shelve instance
   *
   * @default process.env.SHELVE_TOKEN || conf.token (from .shelve)
   * */
  token: string
  /**
   * Whether `token` is a short-lived key issued to the cloud agent the CLI runs in
   */
  keyless?: boolean
  /**
   * The URL of the Shelve instance can be overridden with the `SHELVE_URL` environment variable
   *
   * @default https://app.shelve.cloud
   * @fallback process.env.SHELVE_URL
   * */
  url: string
  /**
   * The default env use by the command like `run`, `push` or `pull`
   */
  defaultEnv?: string
  /**
   * Whether to confirm changes before pushing them to Shelve or updating the .env file (locally)
   *
   * @default false
   * */
  confirmChanges: boolean
  /**
   * Name of your env file
   *
   * @default '.env'
   * */
  envFileName: string
  /**
   * Automatically uppercase the keys of the variables
   *
   * @default true
   * */
  autoUppercase: boolean
  /**
   * Automatically create the project if it doesn't exist
   *
   * @default true
   * */
  autoCreateProject: boolean
  /**
   * The monorepo configuration
   * */
  monorepo?: {
    /**
     * Workspace packages that have their own Shelve config file, excluding the
     * workspace root. These are the targets a root-level command fans out to.
     * */
    paths: string[]
  }
  /**
   * The workspace directory
   * */
  workspaceDir: string
  /**
   * Whether the project is a monorepo
   * */
  isMonoRepo: boolean
  /**
   * Whether the project is at the root level
   * */
  isRoot: boolean
  /**
   * Sync policies for push, pull, and conflict resolution (CLI; merged with server policy when applicable).
   */
  sync?: ShelveSyncConfig
}

export type CreateEnvFileInput = {
  /**
   * Name of your env file
   *
   * @default '.env'
   * */
  envFileName: string
  /**
   * The variables to create in the .env file
   * */
  variables: EnvVarExport[]
  /**
   * Whether to confirm changes before updating the .env file
   *
   * @default false
   */
  confirmChanges: boolean
  /**
   * How to merge remote variables into the local env file.
   * @default 'replace'
   */
  pullMode?: 'replace' | 'merge'
}

export type PushEnvFileInput = {
  /**
   * The variables to push to Shelve
   * */
  variables: EnvVar[]
  /**
   * The project to push the variables to
   * */
  project: Project
  /**
   * The team slug, you can find it your team's settings page
   */
  slug: string
  /**
   * The environment to push the variables to
   * */
  environment: Environment
  /**
   * Whether to confirm changes before pushing the variables to Shelve
   *
   * @default false
   */
  confirmChanges: boolean
  /**
   * Automatically uppercase the keys of the variables
   *
   * @default true
   * */
  autoUppercase: boolean
  syncPolicy: ResolvedSyncPolicy
}

export type PushEnvFileResult = {
  pushed: boolean
  variableCount: number
  skippedKeys: string[]
  conflictKeys: string[]
}

export type GetEnvVariables = {
  project: Project
  environmentId: number
  slug: string
}

export type CreateShelveConfigInput = {
  slug?: string
  projectName?: string
}
