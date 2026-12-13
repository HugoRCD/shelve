import { createHash } from 'node:crypto'

/**
 * The app's Content Security Policy: browsers block what it doesn't allow and send what they blocked to
 * `/api/csp-report`. On pages it replaces the `frame-ancestors 'none'` policy that the route rule in
 * `nuxt.config.ts` sets on every response, so it repeats that directive.
 */
const POLICY = [
  'default-src \'self\'',
  // Nuxt Icon and Nuxt UI write `<style>` tags and `style` attributes at runtime, which no hash can cover.
  'style-src \'self\' \'unsafe-inline\'',
  // Avatars come from GitHub, Google or a URL the user saves, which can be plain HTTP on a self-hosted instance.
  'img-src \'self\' data: blob: https: http:',
  'font-src \'self\' data:',
  // Icons missing from the client bundle are fetched from Iconify.
  'connect-src \'self\' https://api.iconify.design https://api2.iconify.design',
  'object-src \'none\'',
  'base-uri \'none\'',
  'form-action \'self\'',
  'frame-ancestors \'none\'',
  'report-uri /api/csp-report',
  'report-to csp',
]

const INLINE_SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/g

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:html', (html, { event }) => {
    // Nuxt's inline scripts (import map, color mode, runtime config) are allowed by their hash, taken from
    // the page being sent, so the policy follows every build and deployment without a nonce in the HTML.
    const hashes = new Set<string>()
    for (const chunk of [...html.head, ...html.bodyPrepend, ...html.body, ...html.bodyAppend]) {
      for (const [, attributes, content] of chunk.matchAll(INLINE_SCRIPT_RE)) {
        // JSON blocks such as the payload are data, never run.
        if (!content || attributes!.includes('application/json')) continue
        hashes.add(`'sha256-${createHash('sha256').update(content).digest('base64')}'`)
      }
    }
    setResponseHeaders(event, {
      'Content-Security-Policy': [`script-src 'self' ${[...hashes].join(' ')}`, ...POLICY].join('; '),
      'Reporting-Endpoints': 'csp="/api/csp-report"',
    })
  })
})
