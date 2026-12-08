---
"@shelve/app": patch
---

Shelve now accepts requests from its own URL (`BETTER_AUTH_URL`, or `NUXT_PUBLIC_APP_URL` when it isn't set) without listing it in `NUXT_PRIVATE_ALLOWED_ORIGINS`. Before, an instance on its own domain refused its own pages' requests, such as email sign-in, until that variable listed the domain.
