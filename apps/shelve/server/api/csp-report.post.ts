import type { RateLimit } from '~~/server/utils/rate-limit'

/** Anyone can post reports, so each address gets an hourly budget: repeats of a violation add nothing to the logs. */
const REPORTS_PER_IP: RateLimit = { max: 60, windowMs: 60 * 60 * 1000 }

/** A reported URL without its query or fragment: pages carry sign-in and CLI login codes there. */
function withoutQuery(value: unknown): string | undefined {
  return typeof value === 'string' ? value.split(/[?#]/)[0]!.slice(0, 300) : undefined
}

/**
 * Logs what the Content-Security-Policy-Report-Only header would have blocked. `report-uri` sends one
 * `{ "csp-report": … }` object, and `report-to` sends an array of reports with camelCase fields.
 */
export default defineEventHandler(async (event) => {
  await enforceRateLimit(`csp-report:ip:${getClientIp(event) ?? 'unknown'}`, REPORTS_PER_IP, 'Too many reports.')
  const body = await readBody(event).catch(() => undefined)
  const reports = Array.isArray(body)
    ? body.filter(report => report?.type === 'csp-violation').map(report => report.body)
    : [body?.['csp-report']]

  for (const report of reports.slice(0, 20)) {
    if (!report || typeof report !== 'object') continue
    console.warn('[csp] would block', {
      directive: String(report.effectiveDirective ?? report['effective-directive'] ?? report['violated-directive'] ?? '').slice(0, 100),
      blocked: withoutQuery(report.blockedURL ?? report['blocked-uri']),
      page: withoutQuery(report.documentURL ?? report['document-uri']),
      source: withoutQuery(report.sourceFile ?? report['source-file']),
      line: Number(report.lineNumber ?? report['line-number']) || undefined,
    })
  }

  setResponseStatus(event, 204)
})
