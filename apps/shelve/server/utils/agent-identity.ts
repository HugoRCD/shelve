import { createRemoteJWKSet, decodeJwt, errors, jwtVerify } from 'jose'
import type { JWTPayload } from 'jose'

type AgentProvider = {
  /** Names the agent's API keys, so at most 25 characters. */
  label: string
  issuer: string
  jwks: ReturnType<typeof createRemoteJWKSet>
  /** The shape `identity` returns, without the provider prefix. */
  pattern: RegExp
  /** What a team trusts, built only from IDs the platform never reassigns. Null when the claims are too broad to trust. */
  identity: (claims: JWTPayload) => string | null
  /** Why `identity` can be null, for the agent's operator. */
  requirement: string
  run: (claims: JWTPayload) => unknown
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
}

export type AgentIdentity = {
  identity: string
  label: string
  run: string | null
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
  const [name, provider] = Object.entries(PROVIDERS).find(([, { issuer: known }]) => known === issuer) ?? []
  if (!name || !provider) throw createError({ statusCode: 401, statusMessage: 'Unknown agent platform' })

  let claims: JWTPayload
  try {
    const verified = await jwtVerify(token, provider.jwks, {
      issuer: provider.issuer,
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
  return { identity: `${name}:${subject}`, label: provider.label, run: typeof run === 'string' ? run.slice(0, 128) : null }
}
