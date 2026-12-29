---
title: Agent access
description: Let any agent read a project's secrets without storing an API key.
---

An agent usually needs an API key pasted into its platform's settings. With Shelve it doesn't. The agent asks for access with a link, and you approve it in the browser. When the agent's platform can prove its identity, you can approve once for every later session.

```bash [terminal]
# In any agent, with no SHELVE_TOKEN
shelve run -- pnpm dev
```

## Approve an agent from a link

Commit a [`shelve.json`](/docs/cli#configuration) with your team `slug`, `project`, and the `defaultEnv` the agent uses. Then:

1. The agent runs `shelve run`. The command stops with a link and a number, which the agent shows you.
2. Open the link. It names the agent, the project, and the environment.
3. Pick the number your agent shows.
4. The agent runs the same command again and gets the secrets.

The agent can read that one environment for 24 hours. It can't change anything. A link works for one hour, and a wrong number refuses the request.

Any member of the team can approve, except in an environment [marked as production](/docs/core-features/environments#mark-an-environment-as-production). Only an admin or owner can let an agent read that one. A member who opens the link can send it to them, with the number.

::callout{type="warning"}
Only approve an agent you know. If someone sends you a link and a number, the request can come from their agent.
::

The page also warns you when the request comes from another network than yours. That's expected for an agent in the cloud, or when you use a VPN. For an agent on your own computer, refuse unless you know the reason.

The CLI only creates links on the server you chose: the one in `SHELVE_URL`, or else the one you logged in to, or else `app.shelve.cloud`. When a repository's `shelve.json` names another server, the command fails with `UNKNOWN_SERVER`. Otherwise that server could pass on a real link and collect the access you approve. If you host Shelve yourself, set `SHELVE_URL` in the agent's environment.

Shelve can't check the name of an unverified agent, so it asks again when the 24 hours end or the agent starts on a new machine. To end access earlier, delete its key on your [API keys](/docs/core-features/api-keys) page.

## Add missing secrets

When the project has a `.env.example`, the link also lists the names in it that Shelve doesn't have yet. For each one, enter a value and choose who can use it: this project, the team, or only you. Leave a field empty when the app doesn't need it.

With **Reuse**, you don't enter a value. You can use your own secret, or copy it from another project. An admin can also use the team's. See [Team and personal secrets](/docs/core-features/shared-secrets).

Shelve saves the values when you pick the number, so they never go through your conversation with the agent. You see where a value comes from, but not the value itself. Reuse only offers projects that have the secret in the same environment. A copy is separate, so a later change in one project doesn't reach the other. A team secret stays linked.

An agent can also ask for a secret later, for example after it adds a new integration:

```bash [terminal]
shelve request STRIPE_SECRET_KEY RESEND_API_KEY
```

The command stops with a link and a number, like `shelve run`. Once you approve, the agent runs it again and learns which secrets are still missing. Its current access keeps working while you decide. Without names, `shelve request` asks for everything in `.env.example`.

The CLI sends names only, never the values in `.env.example`. A link can only add secrets. It can't replace a value that exists, or add one to an environment your [sync policy](/docs/cli/sync-policies) protects.

## Trust an agent for good

Some platforms give each agent a signed identity. When the approval page says **Verified by its platform**, a team admin or owner can check **Don't ask again for this agent**. Every agent with that identity then gets a read-only key that expires after an hour, without a link.

To trust an agent on several environments, copy the identity that `npx @shelve/cli doctor` prints inside the agent. Then open **Team → Agents → Trust an agent**. An API key can't trust an agent.

| Platform | Identity | Which agents match |
|----------|----------|--------------------|
| [Amp](https://ampcode.com/docs/orbs/handling-secrets#oidc) | `amp:workspace:<id>:project:<id>` or `amp:user:<id>:project:<id>` | Every orb of that Amp project. An orb without a project can't be trusted. |
| [Cursor](https://cursor.com/docs/cloud-agent/identity) | `cursor:team:<id>:repo:<repository>` or `cursor:user:<id>:repo:<repository>` | Every cloud agent of that Cursor team, or user without a team, that works on this repository only. |
| [Devin](https://docs.devin.ai/product-guides/oidc) | `devin:org:<id>` | Every session of that Devin organization, whatever its repository. |
| [GitHub Actions](#github-actions) | `github:owner:<id>:repo:<id>` | Every job of that repository that doesn't use a GitHub environment. |
| | `github:owner:<id>:repo:<id>:environment:<name>` | Every job of that repository that uses this GitHub environment. |
| [Vercel](#eve-and-other-code-on-vercel) | `vercel:owner:<id>:project:<id>:environment:<name>` | All code of that Vercel project in this environment. For a custom environment, the name is its ID. |

Anyone who can start a matching agent can read the secrets, so check who has access to the platform's project or organization. To change an agent's environments, remove it and trust it again.

### Devin

Add the action that installs `devin-oidc` to the `initialize` section of your environment blueprint:

```yaml
initialize:
  - uses: github.com/CognitionAI/actions/setup-devin-oidc@main
```

Devin on a custom enterprise domain isn't supported. Its sessions can still ask with a link.

### GitHub Actions

Give the job the `id-token: write` permission. This also covers agents that run in a job, such as Claude Code's action:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v6
      - run: npx @shelve/cli run -- pnpm test
```

The first run fails with a link. Check **Don't ask again for this agent** before you pick the number, then run the job again. Without it, the next job starts on a new machine and asks again.

Anyone who can push a branch can change the workflow and read the secrets. To limit that, run the job in a [GitHub environment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) with protection rules, and trust that identity instead.

Shelve refuses workflows started by `pull_request_target`, because anyone can open a pull request.

### Eve and other code on Vercel

An [Eve](https://eve.dev) agent's sandbox holds no secrets, so its tools read them in the app runtime. Install the CLI package with Vercel's identity helper:

```bash [terminal]
pnpm add @shelve/cli @vercel/oidc
```

Then call `getSecrets` inside the tool:

```ts [agent/tools/list_charges.ts]
import { defineTool } from 'eve/tools'
import { getSecrets } from '@shelve/cli/vercel'
import { z } from 'zod'

export default defineTool({
  description: 'List the latest Stripe charges',
  inputSchema: z.object({}),
  async execute() {
    const { STRIPE_KEY } = await getSecrets({ team: 'acme', project: 'checkout', environment: 'production' })
    const response = await fetch('https://api.stripe.com/v1/charges?limit=5', {
      headers: { Authorization: `Bearer ${STRIPE_KEY}` },
    })
    return response.json()
  },
})
```

The first call fails and prints the identity to trust. Each call reads the current values, so a rotated secret applies without a deploy. Don't return a secret from a tool: the model sees what the tool returns.

`getSecrets` works in any function on Vercel while it handles a request. If you host Shelve yourself, pass its address as `url`.

## What an agent can do

- It reads variables and team secrets in the environments you approved. Any other environment, project or write is refused with `403`.
- It reads your personal secrets only when you pick them on the approval page, or allow them [in your Amp threads](/docs/core-features/shared-secrets#use-them-in-agents).
- The code it runs can read those values. Give agents development secrets, not production ones.
- Its key acts as the member who approved it. When that member leaves the team, the agent loses access. For a trusted agent, another admin must remove it and trust it again.

Removing a trusted agent deletes the keys it holds, so its next request is refused.

## How the CLI signs in

The CLI uses `SHELVE_TOKEN` first, then a key stored by `shelve login`, then a key you approved from a link, then the platform's identity. When none of them gives access, it creates a link. A plain CI job without an agent fails with `AUTH_REQUIRED` instead, unless its platform gives it an identity.

The identity names your Shelve server, so another server can't reuse it. A trusted agent's key stays in memory. A key approved from a link is stored in `~/.config/.shelve-agent.json`, which only the agent's user can read. The CLI doesn't write its offline cache for either.

[Audit logs](/docs/core-features/audit-logs) record an approval as `token.create`, the secrets added with it as `variables.create` or `secret.create`, and a trusted agent's login as `agent.login`. Entries of a verified agent show its thread, session, or run.

On a self-hosted instance, the `url` the CLI uses must match [`NUXT_PUBLIC_APP_URL`](/docs/self-hosting/environment-variables). The server must also reach the platform that signs the identity: `ampcode.com`, `api.cursor.com`, `app.devin.ai`, `token.actions.githubusercontent.com`, or `oidc.vercel.com`.
