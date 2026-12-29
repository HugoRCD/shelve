---
"@shelve/app": minor
---

Amp orbs and Cursor cloud agents can read a project's secrets without an API key. An admin trusts the agent's identity in Team → Agents and picks the project and environments. Each time the agent signs in, it gets a read-only key that expires after an hour, and the audit log shows its thread or run.
