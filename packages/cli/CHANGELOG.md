# @shelve/cli

## 5.4.0

### Minor Changes

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The CLI signs in with the platform's identity in Devin sessions and in GitHub Actions jobs with `id-token: write`. Code on Vercel, such as an Eve agent's tools, reads secrets with `getSecrets` from `@shelve/cli/vercel`.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Without an API key, `shelve run` in an agent now prints a link and a number to approve instead of failing with `AUTH_REQUIRED`. Running the command again picks up the approval. It only asks the server you chose: when a repository names another one, set `SHELVE_URL` if you trust it.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - `shelve import ~/code` finds the `.env` files in a folder and adds what Shelve lacks, to the right projects and environments. When several projects use the same value, you can share it with the team instead of copying it. It only adds to a project your team already has when you select it or pass `--into`, and it leaves out names that make programs load code, such as `NODE_OPTIONS`. It never replaces a value, prints names only, and leaves your files as they are.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - `shelve request STRIPE_SECRET_KEY` lets an agent ask for a missing secret with a link, instead of having you paste it into the chat. The first approval link also lists the names in `.env.example`, and `shelve run` tells an agent which of them Shelve doesn't have.

- [#846](https://github.com/HugoRCD/shelve/pull/846) [`2c81aa8`](https://github.com/HugoRCD/shelve/commit/2c81aa8218075d971c7ac3e3c09252bae1296a00) Thanks [@HugoRCD](https://github.com/HugoRCD)! - `shelve run` no longer passes the `SHELVE_TOKEN` from your shell to the command it runs, so a log or a dependency that dumps the environment doesn't expose that API key. A project variable or template entry named `SHELVE_TOKEN` is still passed. A command that runs `shelve` itself has to get its secrets from the outer `shelve run`, or use a key stored by `shelve login`.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - `shelve run` and `getSecrets` also return the secrets your team shares with the project. `shelve run` adds your personal ones after your next `shelve login`, and says which names come from the team or from you. `pull`, `push`, `diff` and `sync` still only use the project's own variables.

- [#846](https://github.com/HugoRCD/shelve/pull/846) [`2c81aa8`](https://github.com/HugoRCD/shelve/commit/2c81aa8218075d971c7ac3e3c09252bae1296a00) Thanks [@HugoRCD](https://github.com/HugoRCD)! - In an Amp orb or a Cursor cloud agent, the CLI signs in with the agent's own identity when there is no `SHELVE_TOKEN` or stored key. `shelve doctor` prints the identity a team admin needs to trust.

### Patch Changes

- [#830](https://github.com/HugoRCD/shelve/pull/830) [`57f573b`](https://github.com/HugoRCD/shelve/commit/57f573bf0ab57f1fd9767dce5e01d3cbae289717) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The `allowPull` description in `schema.json` now says what it does: it stops `shelve pull` and `shelve sync` from writing an environment's values to the `.env` file, and doesn't stop `shelve run` or the API from reading them.

- [#849](https://github.com/HugoRCD/shelve/pull/849) [`732c9a9`](https://github.com/HugoRCD/shelve/commit/732c9a9f3ebf9ef899f89f9fe2c86f6e16ec8cf7) Thanks [@HugoRCD](https://github.com/HugoRCD)! - `shelve login --no-browser` now works. The flag was ignored before, so the CLI still opened your browser. `shelve login --help` shows that spelling instead of `--noBrowser`, which keeps working.

  `shelve run --no-cache` now works. The flag was ignored before, so the CLI still read and wrote the cache. The first successful run in each project and environment deletes the file that older versions wrote anyway. Combining the flag with `--offline` is now an error.

  `shelve run --cache-ttl 0` now means that the CLI never falls back to the cache. It used to accept a cache of any age.

- [#849](https://github.com/HugoRCD/shelve/pull/849) [`732c9a9`](https://github.com/HugoRCD/shelve/commit/732c9a9f3ebf9ef899f89f9fe2c86f6e16ec8cf7) Thanks [@HugoRCD](https://github.com/HugoRCD)! - `shelve run` no longer starts your command from its offline cache when Shelve refuses the API key, for example after you revoked it. It fails and deletes the cache of that key for the environment. The cache still works when Shelve can't be reached, unless its date is in the future because the clock was ahead.

  Each API key now has its own cache file, so a refused key doesn't delete the cache of another one. After updating, run `shelve run` online once in each project and environment. Until then, neither `--offline` nor the automatic fallback has a cache to use. If you also use an older CLI on the same machine, it loses its offline copy whenever the new version runs.

  After each successful fetch, `shelve run` also deletes the cache files that it hasn't used for 30 days, unless you pass `--no-cache`.

## 5.3.1

### Patch Changes

- [#818](https://github.com/HugoRCD/shelve/pull/818) [`d3fbef3`](https://github.com/HugoRCD/shelve/commit/d3fbef3fdfe6eaaec42c20d96bda5dec70691705) Thanks [@HugoRCD](https://github.com/HugoRCD)! - API tokens are now API keys, verified by Better Auth's api-key plugin. The `tokens` table becomes `api_keys`, with the plugin's field names. Existing `she_` keys keep working: a migration re-encodes their stored hashes into the plugin's format. Scopes, IP allowlists and audit logs work as before. The page moves to `/user/api-keys`, and `/user/tokens` redirects to it. An expired key is now deleted the first time someone tries to use it.

- [#827](https://github.com/HugoRCD/shelve/pull/827) [`93a9c24`](https://github.com/HugoRCD/shelve/commit/93a9c243049c8decf6c335a4712b3da8ac99603b) Thanks [@HugoRCD](https://github.com/HugoRCD)! - When Shelve refuses a request and says why, the CLI shows that reason instead of a generic access-denied message.

- [#819](https://github.com/HugoRCD/shelve/pull/819) [`8155b2c`](https://github.com/HugoRCD/shelve/commit/8155b2c913ffb47d9ea7a0fcca307235808d9f69) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Call API tokens "API keys" in CLI messages, matching the app. `SHELVE_TOKEN`, `--token`, `--with-token` and the `token` config key are unchanged.

- [#805](https://github.com/HugoRCD/shelve/pull/805) [`becb6f8`](https://github.com/HugoRCD/shelve/commit/becb6f873c1c4e01286a26fcd7b94ee285a45a55) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Only send the stored token to the server it was issued for, and harden login, env file paths and .env output

## 5.3.0

### Minor Changes

- [#766](https://github.com/HugoRCD/shelve/pull/766) [`ff8d85f`](https://github.com/HugoRCD/shelve/commit/ff8d85f5c26986c89f218d12e596724c914f3069) Thanks [@voidhrithik](https://github.com/voidhrithik)! - From a monorepo root, `push`, `pull`, `diff` and `sync` now run once per package that has its own `shelve.json`, and `--path <dir>` targets a single one. Root `shelve.json` settings reach sub-packages instead of being dropped, though `project` stays per-package.

  Three things that were quietly broken now behave: `autoCreateProject: false` stops project creation even under `--yes`, `diff` no longer writes an empty env file or creates projects, and `shelve run` falls back to its encrypted cache when the API call fails instead of exiting.

  Errors in `--json` mode now print the documented envelope on stderr rather than a stack trace. When a package fails partway through a fan-out, the error names it and lists the packages that already finished, in the prose hint and in `error.context`.

## 5.2.0

### Minor Changes

- [#756](https://github.com/HugoRCD/shelve/pull/756) [`13840b5`](https://github.com/HugoRCD/shelve/commit/13840b5f43d3ce786ea9ca785bfd0ae53ec3ffd3) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add browser-based device login for the CLI (`shelve login` opens Shelve to approve; auto-creates a revocable CLI API token). Keeps `SHELVE_TOKEN`, `--token`, and `--with-token` for CI and manual tokens. Login and authorize pages show CLI-specific messaging when redirecting from the device flow.

## 5.1.0

### Minor Changes

- [#751](https://github.com/HugoRCD/shelve/pull/751) [`f9a0848`](https://github.com/HugoRCD/shelve/commit/f9a0848a7177371432aa2285dd0a34bc6a6943e1) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add agent-friendly global flags (`--json`, `--quiet`, `--yes`, `--non-interactive`), structured JSON errors on stderr, non-interactive guards across all commands, and machine-readable output for query commands. Adds `shelve doctor`, `run` spawn JSON events, GitHub Action, CI playground smoke tests, LP skills manifest check, troubleshooting docs, `shelve-app` agent skill, and llms.txt skill links. Includes `login --token`, `generate --type`, HTTP debug logging, fixes silent fetch failures in `shelve run`, full CLI documentation on shelve.cloud, and a Docus-published agent skill at `/.well-known/skills/`.

- [#752](https://github.com/HugoRCD/shelve/pull/752) [`787cf07`](https://github.com/HugoRCD/shelve/commit/787cf07edc88d16c9cb7037078f52bb00162aba3) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add sync policies for push/pull conflict handling, `shelve diff` and `shelve sync`, server-side protected environments on projects, and consolidate published agent skills into a single comprehensive `shelve` skill (remove `shelve-app`).

### Patch Changes

- [#749](https://github.com/HugoRCD/shelve/pull/749) [`e64d2ec`](https://github.com/HugoRCD/shelve/commit/e64d2ec68fee20a6b335ba6743ee2a158ef06e22) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add a self-contained `playground/run/` fixture and root `pnpm play` scripts so the full `shelve run` flow can be exercised end-to-end without leaving the repo, hitting the production API, or running the Shelve app.

  - A tiny zero-dep `node:http` fake Shelve API (`server.mjs`) seeded with a team / project / 3 environments / variables / a fake token (`seed.json`). Implements the four endpoints `shelve run` calls.
  - An orchestrator (`start.mjs`) that boots the server, waits for `/health`, then spawns the locally-stubbed CLI with the right `SHELVE_*` env vars injected and tears the server down on exit / Ctrl-C.
  - Root scripts: `pnpm play` (= `shelve run dev`), `pnpm play:start`, `pnpm play:fail`, `pnpm play:watch`, `pnpm play:server` (server only). Each runs `pnpm -C packages/cli stub` first so edits in `packages/cli/src/**` are picked up without a rebuild.
  - Two admin endpoints (`POST /__playground/variables`, `POST /__playground/reset`) let you trigger watch-mode reloads from another terminal with a single curl.
  - Not part of the pnpm workspace — `pnpm install` ignores it, no host-project lockfile drift can swallow output.

  Also fixes several long-standing `shelve run` correctness and cross-platform bugs the playground surfaced:

  - **CLI orphaned its own child.** `runMain(main).then(() => process.exit(0))` resolved as soon as the `run` command function returned (right after spawn), killing the CLI before the child had done anything. With `stdio: 'inherit'` the orphaned child kept writing to the terminal so it _looked_ fine, but signal forwarding, watch mode and exit-code propagation were all broken. Fix: the `run` command awaits a never-resolving promise; `child.on('exit')` is now the only path to `process.exit`.
  - **`--watch --restart-on-change` killed the CLI on the first reload.** Killing the old child fired its exit handler which called `process.exit(143)` before the new child could spawn. Fix: mark the outgoing child with `__restarting` so its exit handler is a no-op while watch is swapping in a replacement.
  - **Signal handler leak in watch mode.** Each respawn registered fresh `process.on(SIGINT|TERM|HUP)` listeners. After 10 reloads Node warned. Fix: register process-level signal handlers exactly once and have them target the current child via a module-level ref.
  - **`process.kill(-pid, …)` doesn't work on Windows.** Replaced everywhere with `tree-kill`, which uses `taskkill /F /T` on Windows and process-group kill on Unix. Dropped `detached: true` on spawn — no longer needed for cleanup and was what made the CLI miss `SIGHUP` when the terminal closed.
  - **Package-manager shims (`pnpm.cmd`, `npm.cmd`, `yarn.cmd`) didn't spawn on Windows.** Node's `spawn` doesn't resolve `.cmd` without a shell. Now uses `shell: true` on Windows (the shim chain is killed correctly thanks to `tree-kill`).
  - **Parent-death watchdog.** Both the CLI's `run` command and the playground orchestrator poll their original `ppid` with `process.kill(ppid, 0)` every 2s. If the parent disappears (terminal force-quit, parent SIGKILL'd, Cursor crashed, …), the child tears down its own subtree instead of running orphaned forever and spamming `setRawMode EIO` into whatever terminal it ended up attached to.
  - **Suspiciously-fast exit warning.** If a spawned child exits cleanly in <250ms (probably script-resolution went wrong), the CLI now prints a warning pointing at `--debug` and `shelve run -- <pm> <script>` to bypass script resolution. Script-resolution errors are debug-logged instead of swallowed.

  Smoke-tested all variants — SIGINT, terminal SIGHUP, parent `kill -9`, watch+restart, failing exit codes — on macOS. No orphans, ports always released, exit codes always propagated.

## 5.0.3

### Patch Changes

- [#747](https://github.com/HugoRCD/shelve/pull/747) [`11b0a93`](https://github.com/HugoRCD/shelve/commit/11b0a9323d0291a7305b524559ea7947492b144e) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix `shelve run dev` script resolution, add `--debug` / `SHELVE_DEBUG`, and clean up CLI error output so spinner failures no longer overlap with error messages.

## 5.0.2

### Patch Changes

- [#745](https://github.com/HugoRCD/shelve/pull/745) [`8e6b0ee`](https://github.com/HugoRCD/shelve/commit/8e6b0eea9533d028db08bbebc9dfff2e51f9e069) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix `shelve -v` reporting the cwd project version instead of the CLI version. Fix `shelve login` storing credentials in the legacy `~/.shelve` path while API calls read from XDG/keyring storage.

## 5.0.1

### Patch Changes

- [#734](https://github.com/HugoRCD/shelve/pull/734) [`d63f766`](https://github.com/HugoRCD/shelve/commit/d63f76639df8b635f1b58e4def4e2be4e3aef7b9) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add test coverage for the v5 additions — encrypted offline cache (roundtrip / TTL / token rotation / tampering), OS-keychain credentials with XDG file fallback and legacy `~/.shelve` migration, agent-ignore files, `shelve://` secret references, and `parseDuration`. Along the way, `CredentialsService` now creates `$XDG_CONFIG_HOME` on demand so writes no longer fail on freshly provisioned machines.

## 5.0.0

### Major Changes

- [#731](https://github.com/HugoRCD/shelve/pull/731) [`af6266e`](https://github.com/HugoRCD/shelve/commit/af6266e3c9a0d1a5fee17ba19bea0334bda4625b) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Make `shelve run` the default secret-injection path with offline support, secret references, watch mode, and AI-agent guards. Move CLI credentials to the OS keychain.

  **OS keychain storage**

  - The CLI now stores its API token in the OS keychain via `@napi-rs/keyring` (macOS Keychain, libsecret, Windows Credential Manager). The fallback file is XDG-compliant (`~/.config/.shelve`, mode `0600`) and the legacy `~/.shelve` is migrated automatically on first read.
  - `rc9.readUser` / `rc9.writeUser` are deprecated; we now use `readUserConfig` / `writeUserConfig`.
  - `shelve logout` clears both the keychain entry and the rc file.

  **Encrypted offline cache**

  - After every successful pull, `shelve run` writes an AES-256-GCM cache at `~/.shelve/cache/<sha256(team:project:env)>.json.enc`, with the key derived from the API token via HKDF. Revoking the token makes the cache unreadable.
  - New flags: `--offline` (force cache, fail if absent), `--no-cache` (never read or write), `--cache-ttl 24h` (override freshness).
  - If the API call fails, `shelve run` transparently falls back to a fresh-enough cache and prints a warning instead of crashing.

  **Secret references**

  - `shelve run --template .env.template` resolves `shelve://<team>/<project>/<env>/<KEY>` references against the live or cached secrets, leaving literal values untouched. The template file can be safely committed to Git.

  **Watch mode**

  - `shelve run --watch` polls Shelve for variable changes and forwards `SIGHUP` to the child on update (let Vite/Nuxt/Next handle the reload). Use `--restart-on-change` to instead kill and respawn.

  **AI-agent guards**

  - New `shelve init` writes `.cursorignore`, `.aiderignore`, `.codeiumignore`, `.continueignore`, and a `# shelve-managed-block` in `.gitignore` to keep `.env` out of model contexts.
  - `shelve pull` now detects AI-agent environments via [`std-env`](https://github.com/unjs/std-env) (`cursor`, `claude`, `devin`, `replit`, `gemini`, `codex`, `auggie`, `opencode`, `kiro`, `goose`, `pi`) and prompts before writing plaintext secrets to disk (skip with `--yes`). Set `AI_AGENT=<name>` to force-detect.

- [#732](https://github.com/HugoRCD/shelve/pull/732) [`5e8bf14`](https://github.com/HugoRCD/shelve/commit/5e8bf14fe612e2f281ee116cdfb82e54c7d4e1f6) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Harden API token storage, switch CLI auth to `Authorization: Bearer`, and add scoped tokens.

  **Breaking — token format and storage**

  - Tokens are now generated with `crypto.randomBytes(32)` + Crockford base32 (no more `Math.random`) and stored as `sha256(token)` alongside a non-secret prefix. Plaintext is returned **only at creation** and never readable again. Existing tokens are invalidated by the migration — re-issue them after upgrading.
  - `GET /api/tokens` no longer returns plaintext token values; only `prefix`, `name`, `scopes`, `expiresAt`, `lastUsedAt`, `lastUsedIp` are exposed.
  - Lookup is now an O(1) hash query with `timingSafeEqual` instead of decrypting every token in a loop.

  **Breaking — CLI authentication**

  - The CLI sends `Authorization: Bearer <token>` instead of `Cookie: authToken=…`. The cookie path still works for one release window with `Deprecation` and `Sunset` response headers.

  **New — scoped tokens**

  - Tokens carry granular scopes: `teamIds`, `projectIds`, `environmentIds`, and `permissions: ('read' | 'write')[]`. Scopes are enforced server-side via `requireTokenScope`.
  - Tokens support an optional `expiresAt` and a CIDR `allowedCidrs` allowlist. `lastUsedAt` and `lastUsedIp` are written on each authenticated request.

  The token UI (`/user/tokens` and the create dialog) shows the prefix instead of the full token, displays scopes/expiry/last-used columns, and reveals the secret value only once at creation.

### Patch Changes

- [#730](https://github.com/HugoRCD/shelve/pull/730) [`59d2bf3`](https://github.com/HugoRCD/shelve/commit/59d2bf3141ba2de6a9964115eb25163a3b3b0956) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix `shelve run` subprocess handling and add missing dependencies.

  - Switch from `tinyexec` + `tree-kill` to `node:child_process.spawn` with proper process-group signal forwarding (`process.kill(-pid, signal)` on POSIX). Resolves the long-standing `childPid` bug where signals were never propagated and child trees were left as zombies.
  - Drop the implicit `npx` fallback (~200 ms cold start, broken signals) and use the local `node_modules/.bin/nr` directly when shorthand commands like `pnpm dev` are passed.
  - Declare `tinyexec` and `consola` as direct dependencies of `@shelve/cli`. They were transitive-only before, so installs under npm/yarn/bun broke as soon as pnpm hoisting wasn't there to save the day.

- [#732](https://github.com/HugoRCD/shelve/pull/732) [`4c3fa8d`](https://github.com/HugoRCD/shelve/commit/4c3fa8d0dccff69aababbb3db5c2e562ba6322a7) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix `she_…undefined…` tokens: the Crockford base32 alphabet was missing two
  symbols (only 30 chars instead of 32), so two random bits per token mapped to
  `undefined` and ended up baked into the literal token string. Switched to the
  standard 32-char Crockford alphabet (`0-9` + `A-Z` minus `I/L/O/U`).

  Tokens generated before this fix (with `undefined` baked in) keep working —
  the hash is deterministic against whatever string was issued — but you should
  rotate them: they're shorter than advertised in entropy and noticeably ugly.

## 4.2.0

### Minor Changes

- Support variable groups and descriptions in `.env` file output. Pulled variables are now organized by group with section headers (`# ---- Group ----`) and inline description comments. The `pull` command also auto-generates a `.env.example` file alongside the `.env` file.

## 4.1.7

### Patch Changes

- a84dc7f: fix: allow global commands (login, logout, me) to work without package.json
