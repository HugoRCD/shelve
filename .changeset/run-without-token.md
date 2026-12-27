---
"@shelve/cli": minor
---

`shelve run` no longer passes `SHELVE_TOKEN` to the command it runs, so a leaked log or a dependency can't expose the API key. A command that runs `shelve` itself has to get its secrets from the outer `shelve run`.
