---
"@shelve/cli": minor
---

`shelve run` and `getSecrets` also return the secrets your team shares with the project. `shelve run` adds your personal ones after your next `shelve login`, and says which names come from the team or from you. `pull`, `push`, `diff` and `sync` still only use the project's own variables.
