---
"@shelve/cli": minor
---

`shelve run` no longer passes the `SHELVE_TOKEN` from your shell to the command it runs, so a log or a dependency that dumps the environment doesn't expose that API key. A project variable or template entry named `SHELVE_TOKEN` is still passed. A command that runs `shelve` itself has to get its secrets from the outer `shelve run`, or use a key stored by `shelve login`.
