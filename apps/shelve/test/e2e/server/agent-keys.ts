/** Test-only: answers for the agent platforms' signing keys with the key set the test signs its tokens with. */
export default defineNitroPlugin(() => {
  const jwks = process.env.TEST_AGENT_JWKS
  if (!jwks) return

  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    return url === 'https://ampcode.com/api/workload-identity/jwks.json' || url === 'https://api.cursor.com/keys'
      ? Promise.resolve(Response.json(JSON.parse(jwks)))
      : realFetch(input, init)
  }
})
