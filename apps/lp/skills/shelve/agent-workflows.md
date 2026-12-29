# Shelve — agent & CI workflows

## Amp orbs and Cursor cloud agents: no API key

With `slug`, `project` and `defaultEnv` in the repo's `shelve.json`, no `SHELVE_TOKEN` and no key stored by `shelve login`, the CLI signs in with the agent's own identity:

```bash
shelve run -- pnpm dev
```

If it fails with `AGENT_NOT_TRUSTED`, give the user the identity and the link from the error. A team admin has to trust it in **Team → Agents**. Don't ask for an API key instead. This access is read-only, so `push` is refused.

Docs: https://shelve.cloud/docs/core-features/trusted-agents

## Default agent workflow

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
