import { boolean, pgEnum, pgTable, varchar, index, uniqueIndex, bigint, integer, timestamp, jsonb } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { TeamRole, Role, AuthType, InvitationStatus } from '../../../../packages/types'
import type { ApiKeyScopes, ShelveSyncConfig } from '../../../../packages/types'

const timestamps = {
  updatedAt: timestamp().notNull().$onUpdate(() => new Date()),
  createdAt: timestamp().defaultNow().notNull(),
}

const DEFAULT_AVATAR = 'https://i.imgur.com/6VBx3io.png'
const DEFAULT_LOGO = 'https://github.com/HugoRCD/shelve/blob/main/assets/default.webp?raw=true'

export const teamRoleEnum = pgEnum('team_role', [
  TeamRole.OWNER,
  TeamRole.ADMIN,
  TeamRole.MEMBER,
])

export const rolesEnum = pgEnum('roles', [
  Role.USER,
  Role.ADMIN,
])

export const authTypesEnum = pgEnum('auth_types', [
  AuthType.GITHUB,
  AuthType.GOOGLE,
  AuthType.EMAIL,
])

export const invitationStatusEnum = pgEnum('invitation_status', [
  InvitationStatus.PENDING,
  InvitationStatus.ACCEPTED,
  InvitationStatus.DECLINED,
  InvitationStatus.EXPIRED,
])

export const cliDeviceAuthStatusEnum = pgEnum('cli_device_auth_status', [
  'pending',
  'approved',
  'denied',
  'expired',
])

export type CliDeviceClientMeta = {
  hostname?: string
  platform?: string
  cliVersion?: string
}

/** What an agent asks to read, and the number that proves the approver is looking at that agent. */
export type CliAgentRequest = {
  /** The platform's name once its token is verified. Otherwise what the agent calls itself. */
  name: string
  /** Set only when the platform's token was verified. */
  identity: string | null
  run: string | null
  team: string
  project: string
  environment: string
  /** The names the agent's app needs. Never their values. */
  secrets: string[]
  number: number
  /** The numbers the approver picks from, `number` included. */
  choices: number[]
  /** The approver's own secrets the agent's current key already reads, kept when the same person approves again. */
  personalSecrets?: ApiKeyScopes['personalSecrets']
}

export const users = pgTable('users', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  username: varchar({ length: 25 }).unique().notNull(),
  email: varchar({ length: 50 }).unique().notNull(),
  emailVerified: boolean().default(false).notNull(),
  avatar: varchar({ length: 500 }).default(DEFAULT_AVATAR).notNull(),
  role: rolesEnum().default(Role.USER).notNull(),
  authType: authTypesEnum().notNull(),
  onboarding: boolean().default(false).notNull(),
  cliInstalled: boolean().default(false).notNull(),
  otpCode: varchar({ length: 6 }),
  otpToken: varchar({ length: 64 }),
  otpExpiresAt: timestamp(),
  otpAttempts: integer().default(0),
  otpLastRequestAt: timestamp(),
  otpVerifyAttempts: integer().default(0).notNull(),
  ...timestamps,
})

export const accounts = pgTable('accounts', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  userId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  // Better Auth's `providerId`, a free string such as `github` or `google`.
  provider: varchar({ length: 32 }).notNull(),
  // Better Auth's `accountId`: the stable ID the provider assigns.
  providerAccountId: varchar({ length: 64 }).notNull(),
  accessToken: varchar({ length: 2048 }),
  refreshToken: varchar({ length: 2048 }),
  idToken: varchar({ length: 4096 }),
  accessTokenExpiresAt: timestamp(),
  refreshTokenExpiresAt: timestamp(),
  scope: varchar({ length: 500 }),
  password: varchar({ length: 255 }),
  ...timestamps,
}, (table) => [
  uniqueIndex('accounts_provider_account_idx').on(table.provider, table.providerAccountId),
  index('accounts_user_idx').on(table.userId),
])

/** Better Auth web sessions. */
export const sessions = pgTable('sessions', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  token: varchar({ length: 255 }).unique().notNull(),
  userId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  expiresAt: timestamp().notNull(),
  ipAddress: varchar({ length: 45 }),
  userAgent: varchar({ length: 512 }),
  ...timestamps,
}, (table) => [index('sessions_user_idx').on(table.userId),])

/** Better Auth one-time values, such as email codes and OAuth state. */
export const verifications = pgTable('verifications', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  identifier: varchar({ length: 255 }).notNull(),
  value: varchar({ length: 2048 }).notNull(),
  expiresAt: timestamp().notNull(),
  ...timestamps,
}, (table) => [index('verifications_identifier_idx').on(table.identifier),])

/** Email code requests per email in the current hour, kept apart from `users` so emails without an account count too. */
export const otpRequests = pgTable('otp_requests', {
  email: varchar({ length: 255 }).primaryKey(),
  count: integer().notNull(),
  windowStart: timestamp().notNull(),
})

/** Requests counted for a rate limit in its current window, one row per key such as `invitation:user:42`. */
export const rateLimits = pgTable('rate_limits', {
  key: varchar({ length: 128 }).primaryKey(),
  count: integer().notNull(),
  windowStart: timestamp().notNull(),
}, (table) => [index('rate_limits_window_start_idx').on(table.windowStart)])

export const githubApp = pgTable('github_app', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  installationId: bigint({ mode: 'number' }).notNull(),
  isOrganisation: boolean().default(false).notNull(),
  userId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  ...timestamps,
})

export const teams = pgTable('teams', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  name: varchar({ length: 50 }).notNull(),
  slug: varchar({ length: 50 }).unique().notNull(),
  logo: varchar({ length: 500 }).default('https://github.com/HugoRCD/shelve/blob/main/assets/default.webp?raw=true').notNull(),
  // When an admin confirmed that every production environment is marked, which ends the warning about the others.
  productionReviewedAt: timestamp(),
  ...timestamps,
}, (table) => [uniqueIndex('teams_slug_idx').on(table.slug)])

export const members = pgTable('members', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  userId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  teamId: bigint({ mode: 'number' }).references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  role: teamRoleEnum().default(TeamRole.MEMBER).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('members_user_team_idx').on(table.userId, table.teamId),
  index('members_role_idx').on(table.role),
  index('members_team_role_idx').on(table.teamId, table.role)
])

export const invitations = pgTable('invitations', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  email: varchar({ length: 50 }).notNull(),
  teamId: bigint({ mode: 'number' }).references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  role: teamRoleEnum().default(TeamRole.MEMBER).notNull(),
  token: varchar({ length: 64 }).unique().notNull(),
  status: invitationStatusEnum().default(InvitationStatus.PENDING).notNull(),
  invitedById: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
  expiresAt: timestamp().notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('invitations_token_idx').on(table.token),
  uniqueIndex('invitations_email_team_idx').on(table.email, table.teamId),
  index('invitations_team_idx').on(table.teamId),
  index('invitations_status_idx').on(table.status),
])

export const projects = pgTable('projects', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  name: varchar({ length: 50 }).notNull(),
  teamId: bigint({ mode: 'number' }).references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  description: varchar({ length: 500 }).default('').notNull(),
  repository: varchar({ length: 200 }).default('').notNull(),
  projectManager: varchar({ length: 200 }).default('').notNull(),
  homepage: varchar({ length: 200 }).default('').notNull(),
  variablePrefix: varchar({ length: 500 }).default('').notNull(),
  logo: varchar({ length: 500 }).default(DEFAULT_LOGO).notNull(),
  encryptedDek: varchar({ length: 1024 }),
  syncPolicy: jsonb().$type<ShelveSyncConfig | null>(),
  ...timestamps,
}, (table) => [
  uniqueIndex('projects_team_name_idx').on(table.teamId, table.name),
  index('projects_team_idx').on(table.teamId),
])

export const variableGroups = pgTable('variable_groups', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  name: varchar({ length: 50 }).notNull(),
  description: varchar({ length: 500 }).default('').notNull(),
  position: integer().default(0).notNull(),
  projectId: bigint({ mode: 'number' }).references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('variable_groups_project_name_idx').on(table.projectId, table.name),
  index('variable_groups_project_idx').on(table.projectId),
])

export const variables = pgTable('variables', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  projectId: bigint({ mode: 'number' }).references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  key: varchar({ length: 50 }).notNull(),
  description: varchar({ length: 500 }),
  groupId: bigint({ mode: 'number' }).references(() => variableGroups.id, { onDelete: 'set null' }),
  ...timestamps,
}, (table) => [
  uniqueIndex('variables_project_key_idx').on(table.projectId, table.key),
  index('variables_key_idx').on(table.key),
  index('variables_project_idx').on(table.projectId),
  index('variables_group_idx').on(table.groupId),
])

export const variableValues = pgTable('variable_values', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  variableId: bigint({ mode: 'number' }).references(() => variables.id, { onDelete: 'cascade' }).notNull(),
  environmentId: bigint({ mode: 'number' }).references(() => environments.id, { onDelete: 'cascade' }).notNull(),
  value: varchar({ length: 4000 }).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('variable_values_variable_env_idx').on(
    table.variableId,
    table.environmentId
  ),
  index('variable_values_env_idx').on(table.environmentId),
])

/** A secret several of a team's projects share: changing it once changes it for all of them. */
export const teamSecrets = pgTable('team_secrets', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  teamId: bigint({ mode: 'number' }).references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  key: varchar({ length: 50 }).notNull(),
  ...timestamps,
}, (table) => [uniqueIndex('team_secrets_team_key_idx').on(table.teamId, table.key)])

export const teamSecretValues = pgTable('team_secret_values', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  teamSecretId: bigint({ mode: 'number' }).references(() => teamSecrets.id, { onDelete: 'cascade' }).notNull(),
  environmentId: bigint({ mode: 'number' }).references(() => environments.id, { onDelete: 'cascade' }).notNull(),
  value: varchar({ length: 8000 }).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('team_secret_values_secret_env_idx').on(table.teamSecretId, table.environmentId),
  index('team_secret_values_env_idx').on(table.environmentId),
])

/** The projects a team secret reaches. */
export const teamSecretProjects = pgTable('team_secret_projects', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  teamSecretId: bigint({ mode: 'number' }).references(() => teamSecrets.id, { onDelete: 'cascade' }).notNull(),
  projectId: bigint({ mode: 'number' }).references(() => projects.id, { onDelete: 'cascade' }).notNull(),
}, (table) => [
  uniqueIndex('team_secret_projects_secret_project_idx').on(table.teamSecretId, table.projectId),
  index('team_secret_projects_project_idx').on(table.projectId),
])

/** A secret only its owner uses, in every project they open. */
export const personalSecrets = pgTable('personal_secrets', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  userId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  key: varchar({ length: 50 }).notNull(),
  value: varchar({ length: 8000 }).notNull(),
  // Whether trusted cloud agents get it in sessions the owner started.
  inOwnAgents: boolean().default(false).notNull(),
  ...timestamps,
}, (table) => [uniqueIndex('personal_secrets_user_key_idx').on(table.userId, table.key)])

/** Cloud agents trusted to read a project's variables: they sign in with their platform's identity token instead of an API key. */
export const trustedAgents = pgTable('trusted_agents', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  // The agent's identity as `verifyAgentToken` returns it, such as `amp:workspace:<id>:project:<id>`.
  identity: varchar({ length: 512 }).notNull(),
  teamId: bigint({ mode: 'number' }).references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  projectId: bigint({ mode: 'number' }).references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  environmentIds: jsonb().$type<number[]>().notNull(),
  // The keys the agent gets act as this member.
  createdById: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  lastUsedAt: timestamp(),
  ...timestamps,
}, (table) => [
  uniqueIndex('trusted_agents_project_identity_idx').on(table.projectId, table.identity),
  index('trusted_agents_team_idx').on(table.teamId),
])

/** API keys, Better Auth's `apikey` model with its field names. Scopes, the IP allowlist and `lastUsedIp` are Shelve's. */
export const apiKeys = pgTable('api_keys', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  // SHA-256 of the key, as unpadded base64url. The key itself is shown once, when it is created.
  key: varchar({ length: 64 }).unique().notNull(),
  // The key's first characters, shown in the UI.
  start: varchar({ length: 16 }).notNull(),
  name: varchar({ length: 25 }).notNull(),
  referenceId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }).notNull(),
  // No access by default: only Shelve's API key routes set scopes.
  scopes: jsonb().$type<ApiKeyScopes>().default({ permissions: [] }).notNull(),
  allowedCidrs: jsonb().$type<string[]>().default([]).notNull(),
  expiresAt: timestamp(),
  lastRequest: timestamp(),
  lastUsedIp: varchar({ length: 45 }),
  // Set on the short-lived keys trusted agents get, so removing the agent revokes them.
  trustedAgentId: bigint({ mode: 'number' }).references(() => trustedAgents.id, { onDelete: 'cascade' }),
  // The agent's thread or run on its platform, for the audit log.
  agentRun: varchar({ length: 128 }),
  configId: varchar({ length: 32 }).default('default').notNull(),
  prefix: varchar({ length: 32 }),
  enabled: boolean().default(true).notNull(),
  rateLimitEnabled: boolean().default(false).notNull(),
  rateLimitTimeWindow: integer(),
  rateLimitMax: integer(),
  requestCount: integer().default(0).notNull(),
  remaining: integer(),
  refillInterval: integer(),
  refillAmount: integer(),
  lastRefillAt: timestamp(),
  permissions: varchar({ length: 2048 }),
  metadata: varchar({ length: 2048 }),
  ...timestamps,
}, (table) => [
  uniqueIndex('api_keys_key_idx').on(table.key),
  index('api_keys_reference_idx').on(table.referenceId),
  index('api_keys_start_idx').on(table.start),
  index('api_keys_trusted_agent_idx').on(table.trustedAgentId),
])

export const cliDeviceAuth = pgTable('cli_device_auth', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  deviceCodeHash: varchar({ length: 64 }).unique().notNull(),
  userCode: varchar({ length: 9 }).unique().notNull(),
  status: cliDeviceAuthStatusEnum().default('pending').notNull(),
  userId: bigint({ mode: 'number' }).references(() => users.id, { onDelete: 'cascade' }),
  apiKeyId: bigint({ mode: 'number' }).references(() => apiKeys.id, { onDelete: 'set null' }),
  accessToken: varchar({ length: 128 }),
  clientMeta: jsonb().$type<CliDeviceClientMeta>(),
  /** Set when an agent asks for access to one environment, instead of a person running `shelve login`. */
  agentRequest: jsonb().$type<CliAgentRequest>(),
  /** The address the CLI started the request from, kept while it's pending. */
  ip: varchar({ length: 45 }),
  expiresAt: timestamp().notNull(),
  createdAt: timestamp().defaultNow().notNull(),
}, (table) => [
  uniqueIndex('cli_device_auth_user_code_idx').on(table.userCode),
  index('cli_device_auth_expires_idx').on(table.expiresAt),
])

export const environments = pgTable('environments', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  name: varchar({ length: 25 }).notNull(),
  teamId: bigint({ mode: 'number' }).references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  // Set by a team admin. Personal secrets never apply here.
  isProduction: boolean().default(false).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('environments_team_name_idx').on(table.teamId, table.name),
  index('environments_team_idx').on(table.teamId),
])

export const auditLogs = pgTable('audit_logs', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  // No foreign key: a deleted team's entries stay until the retention window deletes them.
  teamId: bigint({ mode: 'number' }),
  actorType: varchar({ length: 16 }).notNull(),
  actorId: bigint({ mode: 'number' }),
  action: varchar({ length: 64 }).notNull(),
  resourceType: varchar({ length: 32 }),
  resourceId: varchar({ length: 64 }),
  ip: varchar({ length: 45 }),
  userAgent: varchar({ length: 256 }),
  metadata: jsonb().$type<Record<string, unknown>>(),
  createdAt: timestamp().defaultNow().notNull(),
}, (table) => [
  index('audit_logs_team_idx').on(table.teamId),
  index('audit_logs_created_idx').on(table.createdAt),
  index('audit_logs_team_created_idx').on(table.teamId, table.createdAt),
  index('audit_logs_action_idx').on(table.action),
])

export const teamStats = pgTable('team_stats', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  teamId: bigint({ mode: 'number' }).unique().references(() => teams.id, { onDelete: 'set null' }),
  pushCount: integer('push_count').notNull().default(0),
  pullCount: integer('pull_count').notNull().default(0),
  ...timestamps,
}, (table) => [uniqueIndex('team_stats_id_idx').on(table.id)])

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  })
}))

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  })
}))

export const githubAppRelations = relations(githubApp, ({ one }) => ({
  users: one(users, {
    fields: [githubApp.userId],
    references: [users.id],
  })
}))

export const teamsRelations = relations(teams, ({ many }) => ({
  members: many(members),
  projects: many(projects),
  environments: many(environments),
  invitations: many(invitations),
  auditLogs: many(auditLogs),
}))

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  team: one(teams, {
    fields: [auditLogs.teamId],
    references: [teams.id],
  }),
}))

export const membersRelations = relations(members, ({ one }) => ({
  team: one(teams, {
    fields: [members.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [members.userId],
    references: [users.id],
  })
}))

export const invitationsRelations = relations(invitations, ({ one }) => ({
  team: one(teams, {
    fields: [invitations.teamId],
    references: [teams.id],
  }),
  invitedBy: one(users, {
    fields: [invitations.invitedById],
    references: [users.id],
  })
}))

export const projectsRelations = relations(projects, ({ one, many }) => ({
  team: one(teams, {
    fields: [projects.teamId],
    references: [teams.id],
  }),
  variableGroups: many(variableGroups),
}))

export const variableGroupsRelations = relations(variableGroups, ({ one, many }) => ({
  project: one(projects, {
    fields: [variableGroups.projectId],
    references: [projects.id],
  }),
  variables: many(variables),
}))

export const variablesRelations = relations(variables, ({ one, many }) => ({
  project: one(projects, {
    fields: [variables.projectId],
    references: [projects.id],
  }),
  group: one(variableGroups, {
    fields: [variables.groupId],
    references: [variableGroups.id],
  }),
  values: many(variableValues)
}))

export const apiKeysRelations = relations(apiKeys, ({ one }) => ({
  user: one(users, {
    fields: [apiKeys.referenceId],
    references: [users.id],
  })
}))

export const trustedAgentsRelations = relations(trustedAgents, ({ one }) => ({
  project: one(projects, {
    fields: [trustedAgents.projectId],
    references: [projects.id],
  }),
  createdBy: one(users, {
    fields: [trustedAgents.createdById],
    references: [users.id],
  }),
}))

export const teamSecretsRelations = relations(teamSecrets, ({ many }) => ({
  values: many(teamSecretValues),
  projects: many(teamSecretProjects),
}))

export const teamSecretValuesRelations = relations(teamSecretValues, ({ one }) => ({
  secret: one(teamSecrets, {
    fields: [teamSecretValues.teamSecretId],
    references: [teamSecrets.id],
  }),
}))

export const teamSecretProjectsRelations = relations(teamSecretProjects, ({ one }) => ({
  secret: one(teamSecrets, {
    fields: [teamSecretProjects.teamSecretId],
    references: [teamSecrets.id],
  }),
}))

export const environmentsRelations = relations(environments, ({ one, many }) => ({
  team: one(teams, {
    fields: [environments.teamId],
    references: [teams.id],
  }),
  values: many(variableValues)
}))

export const variableValuesRelations = relations(variableValues, ({ one }) => ({
  variable: one(variables, {
    fields: [variableValues.variableId],
    references: [variables.id],
  }),
  environment: one(environments, {
    fields: [variableValues.environmentId],
    references: [environments.id],
  })
}))
