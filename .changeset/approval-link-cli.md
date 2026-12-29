---
"@shelve/cli": minor
---

Without an API key, `shelve run` in an agent now prints a link and a number to approve instead of failing with `AUTH_REQUIRED`. Running the command again picks up the approval. It only asks the server you chose: when a repository names another one, set `SHELVE_URL` if you trust it.
