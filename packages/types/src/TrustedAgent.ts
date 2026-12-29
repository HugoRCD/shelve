import type { Project } from './Project'
import type { User } from './User'

/** A cloud agent that signs in with its platform's identity token to read a project's variables. */
export type TrustedAgent = {
  id: number
  /** Printed by `shelve doctor` inside the agent, such as `amp:workspace:<id>:project:<id>`. */
  identity: string
  environmentIds: number[]
  lastUsedAt: Date | null
  createdAt: Date
  project: Pick<Project, 'id' | 'name'>
  /** The member the agent's keys act as. The agent loses access when they leave the team. */
  createdBy: Pick<User, 'id' | 'username' | 'avatar'>
}

export type AgentLoginInput = {
  /** The platform's identity token, minted for this Shelve server's origin. */
  token: string
  team: string
  project: string
}

export type AgentLoginResponse = {
  key: string
  expiresAt: string
}
