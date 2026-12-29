export enum EnvType {
  DEVELOPMENT = 'development',
  PREVIEW = 'preview',
  PRODUCTION = 'production',
}

export type Environment = {
  id: number
  name: string
  teamId: number
  /** Whether a team admin marked it as production, where personal secrets never apply. */
  isProduction: boolean
  createdAt: Date
  updatedAt: Date
}

export type CreateEnvironmentInput = {
  name: string
  isProduction?: boolean
  teamId: number
}

export type UpdateEnvironmentInput = {
  id: number
  name: string
  /** Unchanged when left out. */
  isProduction?: boolean
  teamId: number
}
