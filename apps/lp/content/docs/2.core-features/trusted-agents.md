---
title: Trusted Agents
description: Let Amp orbs and Cursor cloud agents read a project's secrets without storing an API key.
---

A cloud agent usually needs an API key pasted into its platform's settings. A trusted agent doesn't: the CLI proves which project the agent works for with an identity token from the platform, and Shelve gives it a read-only key that expires after an hour.

```bash [terminal]
# In a trusted agent, with no SHELVE_TOKEN
shelve run -- pnpm dev
```

## Trust an agent

1. Commit a `shelve.json` with your team `slug` and `project`, or set `SHELVE_TEAM_SLUG` and `SHELVE_PROJECT` in the agent.
2. Run `npx @shelve/cli doctor` inside the agent. It prints the agent's identity.
3. In Shelve, open **Team → Agents → Trust an agent**. Paste the identity, then pick the project and the environments it may read.

You need to be an admin or owner of the team. This step needs a signed-in session: an API key can't trust an agent.

::callout{type="warning"}
Only paste an identity from an agent you started yourself. Every agent with that identity can read the secrets you pick.
::

## What an identity covers

| Platform | Identity | Which agents match |
|----------|----------|--------------------|
| [Amp orbs](https://ampcode.com/docs/orbs/handling-secrets#oidc) | `amp:workspace:<id>:project:<id>` or `amp:user:<id>:project:<id>` | Every orb of that Amp project. An orb without a project can't be trusted. |
| [Cursor cloud agents](https://cursor.com/docs/cloud-agent/identity) | `cursor:team:<id>:repo:<repository>` or `cursor:user:<id>:repo:<repository>` | Every agent of that Cursor team, or user without a team, that works on this repository only. |

Anyone who can start a matching agent can read the secrets, so check who has access to the Amp project or Cursor team. To change an agent's environments, remove it and trust it again.

## What an agent can do

- It reads variables in the environments you picked. Any other environment, project or write is refused with `403`.
- The code it runs can read those values. Give agents development secrets, not production ones.
- Its key acts as the member who trusted it. When that member leaves the team, the agent loses access until another admin removes it and trusts it again.

Removing an agent deletes the keys it holds, so its next request is refused.

## How the CLI signs in

The CLI uses `SHELVE_TOKEN` first, then a key stored by `shelve login`, then the agent's identity. The identity token names your Shelve server, so another server can't reuse it. The key stays in memory, and the CLI doesn't write its offline cache.

Logins are recorded in the [audit logs](/docs/core-features/audit-logs) as `agent.login`. Entries show the agent's Amp thread or Cursor agent ID instead of an API key.

On a self-hosted instance, the `url` the CLI uses must match [`NUXT_PUBLIC_APP_URL`](/docs/self-hosting/environment-variables), and the server must be able to reach `ampcode.com` or `api.cursor.com`.
