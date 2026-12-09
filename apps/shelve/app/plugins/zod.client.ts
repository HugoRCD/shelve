import { z } from 'zod'

// Zod probes for eval to compile faster parsers. The Content Security Policy doesn't allow eval, so the probe
// would send a violation report from every page with a form. Zod probes when a schema is built, and the router
// loads the first page's modules before plugins run their setup, so this runs when the plugin is imported.
z.config({ jitless: true })

export default defineNuxtPlugin(() => {})
