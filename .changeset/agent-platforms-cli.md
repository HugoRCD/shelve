---
"@shelve/cli": minor
---

The CLI signs in with the platform's identity in Devin sessions and in GitHub Actions jobs with `id-token: write`. Code on Vercel, such as an Eve agent's tools, reads secrets with `getSecrets` from `@shelve/cli/vercel`.
