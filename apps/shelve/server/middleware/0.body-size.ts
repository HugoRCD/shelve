import type { H3Event } from 'h3'

/**
 * Vercel's default limit for function request bodies ("4.5 MB", read here as MiB), so a self-hosted server
 * refuses no body that shelve.cloud accepts.
 */
const MAX_BODY_BYTES = 4.5 * 1024 * 1024

/** Where h3's `readBody`, `readRawBody` and `toWebRequest` look first for a body that was already read. */
const RAW_BODY = Symbol.for('h3RawBody')

function tooLarge(event: H3Event) {
  // Closes the connection after the 413, so the client can't keep streaming the rest of the body.
  setResponseHeader(event, 'Connection', 'close')
  return createError({ statusCode: 413, statusMessage: 'Request body too large' })
}

/**
 * Reads each request body once, up to `MAX_BODY_BYTES`, before any route does. Otherwise h3 buffers a body of
 * any size, chunked ones included, and some routes read theirs without a sign-in. Vercel enforces its own
 * limit; this one protects servers started with `node .output/server/index.mjs`.
 */
export default defineEventHandler(async (event) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(event.method)) return
  const { req } = event.node
  const declared = Number(req.headers['content-length'] ?? 0)
  if (!declared && !/\bchunked\b/i.test(req.headers['transfer-encoding'] ?? '')) return
  if (declared > MAX_BODY_BYTES) throw tooLarge(event)

  const body = await new Promise<Buffer>((resolve, reject) => {
    // Copies chunks into one growing buffer: keeping each chunk would cost a Buffer object per byte of a body
    // sent in one-byte chunks.
    let buffer = Buffer.alloc(16 * 1024)
    let size = 0
    const onData = (chunk: Buffer) => {
      if (size + chunk.length > MAX_BODY_BYTES) {
        req.off('data', onData).pause()
        reject(tooLarge(event))
        return
      }
      if (size + chunk.length > buffer.length) {
        const grown = Buffer.alloc(Math.min(MAX_BODY_BYTES, Math.max(buffer.length * 2, size + chunk.length)))
        buffer.copy(grown, 0, 0, size)
        buffer = grown
      }
      size += chunk.copy(buffer, size)
    }
    req.on('data', onData).once('end', () => resolve(buffer.subarray(0, size))).once('error', reject)
  })
  Object.assign(req, { [RAW_BODY]: body })
})
