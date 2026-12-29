# Shelve — agent & CI workflows

## No API key needed

With `slug`, `project` and `defaultEnv` in the repo's `shelve.json`, and no `SHELVE_TOKEN`, run the command directly:

```bash
shelve run -- pnpm dev
```

If it fails with `APPROVAL_REQUIRED`:

1. Show the user the link **and** the number from the error, exactly as printed.
2. Run the same command again. It waits up to a minute for the approval, then fails with the same link. If the user hasn't answered, wait for them instead of looping.

If it fails with `APPROVAL_DENIED`, the user refused. Ask them before you try again. With `UNKNOWN_SERVER`, ask the user whether they trust the server in the error. Never set `SHELVE_URL` without their answer. With `AGENT_NOT_TRUSTED`, give the user the identity and the link from the error.

Don't ask for an API key instead. This access is read-only and covers one environment, so `push` is refused.

### A secret is missing

When `shelve run` warns that names are missing, or your code needs a new secret, ask for it by name:

```bash
shelve request STRIPE_SECRET_KEY
```

Show the link and the number, then run the same command again. It prints which names are still missing. Never pass a value, and never ask the user to paste one into the chat. Ask only for names the app needs. Keep `.env.example` up to date with new names, without real values.

The user chooses who can use each secret: the project, the team, or only them. `shelve run` passes all three. `shelve pull` only writes the project's own, so a secret that is missing from a pulled `.env` can still exist.

In GitHub Actions the job needs `permissions: id-token: write`. In Devin, the blueprint needs the `setup-devin-oidc` action. In code on Vercel, such as an Eve tool, use `getSecrets` from `@shelve/cli/vercel`.

Docs: https://shelve.cloud/docs/core-features/trusted-agents

## With an API key

```bash
export SHELVE_TOKEN="…"
export SHELVE_TEAM_SLUG="my-team"
export SHELVE_PROJECT="my-app"

shelve init
shelve run -- pnpm test
shelve run -- pnpm dev
```

Do **not** run `shelve pull` unless the user explicitly needs an on-disk `.env` file.

## GitHub Actions

```yaml
env:
  SHELVE_TOKEN: ${{ secrets.SHELVE_TOKEN }}
  SHELVE_TEAM_SLUG: my-team
  SHELVE_PROJECT: my-app
  SHELVE_DEFAULT_ENV: ci

steps:
  - run: pnpm install
  - run: npx @shelve/cli run -- pnpm test
```

Use `--non-interactive` in CI (also enabled automatically when `CI=true`).

## Parsing CLI output in scripts

```bash
CONFIG=$(shelve --json config)
PROJECT=$(echo "$CONFIG" | jq -r '.data.project')
```

Errors go to stderr as JSON when `--json` is set. Check exit code `$?`.

## Monorepo

- Each package can have its own `shelve.json` with a different `project`.
- Root `shelve.json` is **merged** in, and holds the settings every package shares (`slug`, `defaultEnv`, `envFileName`, …). The package config wins on conflicts.
- From the workspace root, `push` / `pull` / `diff` / `sync` run once per package that has its own config. `--path <dir>` targets one. `run` never fans out.
- Give the root `shelve.json` a `project` to opt out and treat the root as a single project.
- With `--json`, a fan-out run returns one entry per package under `data.packages`, each with its `path`.

## Offline / air-gapped

After one successful online fetch:

```bash
shelve run --offline -- pnpm build
```

Cache lives at `~/.shelve/cache/` (one file per API key and environment, encrypted with a key derived from the API key). After switching API keys, run online once before `--offline`. `shelve run` deletes a key's file once Shelve refuses that key, but `--offline` never asks Shelve and switching keys keeps the old files until the CLI hasn't used them for 30 days (`--no-cache` runs skip that cleanup), so delete the cache yourself after revoking or replacing a leaked key.

## Secret references (committed templates)

Commit `.env.template`:

```bash
DATABASE_URL=shelve://DATABASE_URL
API_KEY=shelve://production/API_KEY
```

Run with:

```bash
shelve run --template .env.template -- pnpm dev
```

## Watch mode (long-running dev)

```bash
# SIGHUP reload (daemons that re-read env on SIGHUP)
shelve run --watch -- pnpm dev

# Full respawn (Node scripts that read process.env once)
shelve run --watch --restart-on-change -- pnpm dev
```

## When user asks to "add env vars locally"

1. Ask if they need a disk `.env` or runtime injection.
2. If runtime → `shelve run -- <cmd>`.
3. If disk → warn about agent risk, ensure `shelve init`, then `shelve pull --yes --env …` only if they confirm.

## Install / update this skill

```bash
npx skills add https://shelve.cloud
```

Catalog: `https://shelve.cloud/.well-known/skills/index.json` (single skill: `shelve`)
