---
"@shelve/cli": minor
---

`shelve run` no longer passes `SHELVE_TOKEN` to the command it runs, so a log or a dependency that dumps the environment can't expose the API key. A command that runs `shelve` itself has to get its secrets from the outer `shelve run`.
