---
title: Team and personal secrets
description: Share one value between projects, or keep a secret that only you use.
---

A [variable](/docs/core-features/variables) belongs to one project. When five projects use the same OpenAI key, you'd paste it five times and rotate it five times. Two other kinds of secrets avoid that:

| Who can use it | Where you manage it | Use it for |
|----------------|---------------------|------------|
| This project | The project's variables | What the app needs, such as its database |
| The team | **Team → Secrets** | One value that several projects share |
| Only you | **My secrets** | Your own keys, in every project you work on |

[`shelve run`](/docs/cli/run) and [`getSecrets`](/docs/core-features/trusted-agents#eve-and-other-code-on-vercel) return them together. When a name exists more than once, yours wins over the project's, and the project's wins over the team's.

## Share a secret with several projects

1. Open **Team → Secrets** and select **Share a secret**.
2. Enter the name, and pick the projects that use it.
3. Enter a value for each environment that needs one.

To rotate the secret, select **Edit** and enter the new value. Every project gets it the next time it reads its secrets.

The roles are the same as for variables. Any member can add a secret, admins can change it, and owners can delete it. A secret can't reach an environment that one of its projects protects with a [sync policy](/docs/cli/sync-policies).

## Keep a secret for yourself

Open the account menu, and add it in **My secrets**. After your next `shelve login`, `shelve run` passes it to your commands in every project of every team you're in. Teammates and admins can't see it.

Personal secrets never apply in these places:

- **Production:** the environments that a team admin [marks as production](/docs/core-features/environments#mark-an-environment-as-production). A deploy can't depend on one person's key.
- **Protected environments:** those that the project's sync policy closes to pushes.
- **API keys you create by hand:** they often end up in CI, where other people's code runs. Only the key from `shelve login` reads your secrets.

## Use them in agents

When an agent [asks for access](/docs/core-features/trusted-agents), the page lets you choose who can use each missing secret. You can also pick one that you already have, or, as an admin, one that the team has. With an approved link, the agent only reads the personal secrets you pick, for 24 hours. An agent on a computer where you ran `shelve login` uses your own key instead, so it can read all of them.

The roles are the same on that page. Any member can share a new secret with the team, but only an admin can add a project or a value to one that exists.

A trusted agent doesn't ask, so it gets no personal secrets by default. In Amp, you can check **Use it in Amp threads I start** on a secret. Shelve then passes it to trusted Amp agents when all of these are true:

- The verified email of the person who started the thread matches your Shelve account.
- Nobody else can write in the thread.
- You're a member of the project's team.

If you uncheck it, a running agent can still read the secret for up to an hour.

## What `pull` and `push` do

`shelve pull`, `push`, `diff`, and `sync` only use the project's own variables. If `pull` wrote a team secret to your `.env` file, the next `push` would copy it into the project. That copy would then hide every later change to the team's value.

Shelve never shows a team or personal value again after you save it. To check where a value comes from, run `shelve run`: it lists the names the team shares and the names that are your own.
