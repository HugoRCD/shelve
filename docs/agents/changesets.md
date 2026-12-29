# Changesets

Shelve uses [Changesets](https://github.com/changesets/changesets) for versioning and changelog generation.

## When to add a changeset

Every feature, fix, or notable change to the app or the CLI **must** include a changeset. Run `pnpm changeset` from the repo root and select the affected packages:

- `@shelve/app` — for changes to the main Shelve application.
- `@shelve/cli` — for changes to the CLI (published to npm).

Never name `@shelve/lp`, `@shelve/vault`, or `@shelve/base` in a changeset. They have no `version`, so `pnpm version` leaves the file in `.changeset/`, and the release action doesn't publish `@shelve/cli` while a changeset is left. If a change to one of them also changes the app or the CLI, name only `@shelve/app` or `@shelve/cli`. The `changesets` job in CI fails when a changeset would block the release this way.

Choose the semver bump type (`patch`, `minor`, `major`) and write a short summary of the change.

## How it works

1. `pnpm changeset` creates a markdown file in `.changeset/` describing the change.
2. On push to `main`, the `release.yml` GitHub Action detects pending changesets and opens a **"Version packages"** PR that bumps versions and updates changelogs.
3. When that PR is merged, the action publishes `@shelve/cli` to npm (if bumped) and creates draft GitHub releases.

## Scripts

- `pnpm changeset` — create a new changeset.
- `pnpm version` — apply pending changesets (bump versions, update changelogs). Used by CI.
- `pnpm release` — build the CLI and publish to npm. Used by CI.

## What not to do

- Do not manually edit version fields in `package.json` — let changesets handle it.
- Do not skip the changeset for user-facing changes to the app or the CLI; CI will hold the release PR until one is added.
