import { createRemoteJWKSet, decodeJwt, errors, jwtVerify } from 'jose'
import type { JWTPayload } from 'jose'

type AgentProvider = {
  /** Names the agent's API keys, so at most 25 characters. */
  label: string
  /** A pattern when the platform signs each team's tokens under its own issuer, all with the keys in `jwks`. */
  issuer: string | RegExp
  jwks: ReturnType<typeof createRemoteJWKSet>
  /** The shape `identity` returns, without the provider prefix. */
  pattern: RegExp
  /** What a team trusts, built only from IDs the platform never reassigns. Null when the claims are too broad to trust. */
  identity: (claims: JWTPayload) => string | null
  /** Why `identity` can be null, for the agent's operator. */
  requirement: string
  run: (claims: JWTPayload) => unknown
  /** The verified email of the person who started the agent, when nobody else can steer it. */
  startedBy?: (claims: JWTPayload) => unknown
}

const PROVIDERS: Record<string, AgentProvider> = {
  // https://ampcode.com/docs/orbs/handling-secrets#oidc
  amp: {
    label: 'Amp agent',
    issuer: 'https://ampcode.com/api/workload-identity',
    jwks: createRemoteJWKSet(new URL('https://ampcode.com/api/workload-identity/jwks.json')),
    pattern: /^(?:workspace|user):[\w-]+:project:[\w-]+$/,
    // `--subject-scope project`: it names the project's owner, so moving the project to someone else ends the trust.
    identity: ({ sub, token_use: use }) => use === 'exchanged' && sub ? sub : null,
    requirement: 'the orb must belong to an Amp project',
    run: claims => claims.thread_id,
    startedBy: claims => claims.email_verified === true && claims.thread_non_owner_can_influence === false ? claims.email : null,
  },
  // https://cursor.com/docs/cloud-agent/identity
  cursor: {
    label: 'Cursor agent',
    issuer: 'https://api.cursor.com',
    jwks: createRemoteJWKSet(new URL('https://api.cursor.com/keys')),
    pattern: /^(?:team|user):\d+:repo:[\w.-]+(?:\/[\w.-]+)+$/,
    // `repo_urls` is the complete set. `repo_url` only names the first repository, so it can't confine an agent.
    identity: ({ team_id: team, owner_user_id: user, repo_urls: repos }) => {
      const owner = team ? `team:${team}` : user ? `user:${user}` : null
      return owner && Array.isArray(repos) && repos.length === 1 ? `${owner}:repo:${repos[0]}` : null
    },
    requirement: 'the agent must work on exactly one repository',
    run: claims => claims.cloud_agent_id,
  },
  // https://docs.devin.ai/product-guides/oidc
  devin: {
    label: 'Devin',
    issuer: 'https://app.devin.ai',
    jwks: createRemoteJWKSet(new URL('https://app.devin.ai/.well-known/jwks.json')),
    pattern: /^org:[\w-]+$/,
    // No claim names the repository, so an organization is the narrowest thing to trust.
    identity: ({ org_id: org }) => org ? `org:${org}` : null,
    requirement: 'the session must belong to an organization',
    run: claims => claims.devin_id,
  },
  // https://docs.github.com/en/actions/reference/security/oidc
  github: {
    label: 'GitHub Actions',
    issuer: 'https://token.actions.githubusercontent.com',
    jwks: createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks')),
    pattern: /^owner:\d+:repo:\d+(?::environment:[\w.!~*'()%-]+)?$/,
    // A job in a GitHub environment is its own identity, so that environment's protection rules can guard its secrets.
    identity: ({ repository_owner_id: owner, repository_id: repo, environment, event_name: trigger }) => {
      // Anyone can open a pull request, and this trigger runs it with the repository's own permissions.
      if (!owner || !repo || trigger === 'pull_request_target') return null
      const job = typeof environment === 'string' ? `:environment:${encodeURIComponent(environment.toLowerCase())}` : ''
      return `owner:${owner}:repo:${repo}${job}`
    },
    requirement: 'pull_request_target workflows run for pull requests from anyone',
    run: claims => claims.run_id,
  },
  // https://vercel.com/docs/oidc/reference
  vercel: {
    label: 'Vercel',
    // A token with a custom audience always has the team's issuer, and every team's tokens are signed with the same keys.
    issuer: /^https:\/\/oidc\.vercel\.com\/[\w-]+$/,
    jwks: createRemoteJWKSet(new URL('https://oidc.vercel.com/.well-known/jwks')),
    pattern: /^owner:\w+:project:\w+:environment:[\w-]+$/,
    // A custom environment's slug can be given to another one. Its ID can't.
    identity: ({ owner_id: owner, project_id: project, environment, custom_environment_id: custom }) =>
      owner && project && environment ? `owner:${owner}:project:${project}:environment:${custom ?? environment}` : null,
    requirement: 'the token must name a project and an environment',
    run: claims => claims.deployment_id,
  },
}

export type AgentIdentity = {
  identity: string
  label: string
  run: string | null
  startedBy: string | null
}

export function isAgentIdentity(identity: string): boolean {
  const separator = identity.indexOf(':')
  const name = identity.slice(0, separator)
  return Object.hasOwn(PROVIDERS, name) && PROVIDERS[name]!.pattern.test(identity.slice(separator + 1))
}

/** jose's errors for a key set it could not fetch. Every other one means the token itself is bad. */
const JWKS_ERROR_CODES = ['ERR_JWKS_TIMEOUT', 'ERR_JOSE_GENERIC']

/**
 * Verifies an identity token a cloud agent got from its platform.
 * @param audience - This server's origin: a token minted for another service, or another Shelve server, is refused.
 */
export async function verifyAgentToken(token: string, audience: string): Promise<AgentIdentity> {
  let issuer: string | undefined
  try {
    issuer = decodeJwt(token).iss
  } catch { /* Refused below, like an unknown issuer. */ }
  const [name, provider] = Object.entries(PROVIDERS)
    .find(([, { issuer: known }]) => typeof known === 'string' ? known === issuer : !!issuer && known.test(issuer)) ?? []
  if (!name || !provider || !issuer) throw createError({ statusCode: 401, statusMessage: 'Unknown agent platform' })

  let claims: JWTPayload
  try {
    const verified = await jwtVerify(token, provider.jwks, {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp'],
      clockTolerance: 5,
    })
    claims = verified.payload
  } catch (error) {
    if (!(error instanceof errors.JOSEError) || JWKS_ERROR_CODES.includes(error.code)) {
      console.error(`[agents] could not load the ${name} signing keys`, error)
      throw createError({ statusCode: 503, statusMessage: 'Could not verify the agent token, try again' })
    }
    const wrongAudience = error instanceof errors.JWTClaimValidationFailed && error.claim === 'aud'
    throw createError({ statusCode: 401, statusMessage: wrongAudience ? `Agent token must be issued for ${audience}` : 'Invalid agent token' })
  }

  const subject = provider.identity(claims)
  if (!subject || !provider.pattern.test(subject)) {
    throw createError({ statusCode: 403, statusMessage: `${provider.label} cannot be trusted: ${provider.requirement}` })
  }
  const run = provider.run(claims)
  const startedBy = provider.startedBy?.(claims)
  return {
    identity: `${name}:${subject}`,
    label: provider.label,
    run: typeof run === 'string' ? run.slice(0, 128) : null,
    startedBy: typeof startedBy === 'string' ? startedBy : null,
  }
}
