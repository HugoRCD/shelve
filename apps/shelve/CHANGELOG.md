# @shelve/app

## 3.6.1

### Patch Changes

- [#852](https://github.com/HugoRCD/shelve/pull/852) [`dbeb2ae`](https://github.com/HugoRCD/shelve/commit/dbeb2ae53548c65aa05eb2e753c141bb991fe75c) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Self-hosted instances no longer email the username and email address of each new user to `contact@shelve.cloud`. To get these notifications yourself, set `NUXT_PRIVATE_SIGNUP_NOTIFICATION_EMAIL`. Without it, Shelve sends none.

## 3.6.0

### Minor Changes

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Devin, GitHub Actions and Vercel projects can be trusted as agents in Team → Agents, next to Amp and Cursor.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Any agent can ask for access with a link. You see which project and environment it wants, and pick the number it shows to let it read them for 24 hours. In an environment marked as production, only a team admin can approve. The page warns you when the request comes from another network than yours. A team admin can trust a verified agent from the same page.

- [#846](https://github.com/HugoRCD/shelve/pull/846) [`2c81aa8`](https://github.com/HugoRCD/shelve/commit/2c81aa8218075d971c7ac3e3c09252bae1296a00) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Approving a CLI login now asks whether the API key may only read or also write, and can limit it to a team, project and environment. Before, every login created a key with read and write access to all your teams.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The approval page lists the secrets an agent's app needs but the project doesn't have. Enter them there, or reuse the value of another project in the same team and environment without seeing it. They're saved when you pick the number, so they never go through the agent's chat.

- [#847](https://github.com/HugoRCD/shelve/pull/847) [`26f7b24`](https://github.com/HugoRCD/shelve/commit/26f7b246b9a1ab010e46402fede010bdcc1dd2a4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Share one secret between several projects in Team → Secrets, and rotate it in one place. Keep your own keys in My secrets: they follow you to every project, except in the environments an admin marks as production, and nobody else can read them. When an agent asks for a missing secret, you choose whether the project, the team or only you can use it. After the team's first personal secret, admins are asked once about environments that aren't marked.

- [#846](https://github.com/HugoRCD/shelve/pull/846) [`2c81aa8`](https://github.com/HugoRCD/shelve/commit/2c81aa8218075d971c7ac3e3c09252bae1296a00) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Amp orbs and Cursor cloud agents can read a project's secrets without an API key. An admin trusts the agent's identity in Team → Agents and picks the project and environments. Each time the agent signs in, it gets a read-only key that expires after an hour, and the audit log shows its thread or run.

### Patch Changes

- [#833](https://github.com/HugoRCD/shelve/pull/833) [`d7fa4f0`](https://github.com/HugoRCD/shelve/commit/d7fa4f05297f0c83c15bc255c370e6166e6fa964) Thanks [@HugoRCD](https://github.com/HugoRCD)! - When you approve a CLI login from a browser that isn't on the same network as the terminal, the authorize page now asks for the code the terminal shows before it creates the API key.

- [#841](https://github.com/HugoRCD/shelve/pull/841) [`c306b51`](https://github.com/HugoRCD/shelve/commit/c306b518362b09372ba95be9d778b998e75542c8) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The app now enforces its Content Security Policy: browsers refuse scripts and other resources the policy doesn't allow, and still report what they block.

- [#836](https://github.com/HugoRCD/shelve/pull/836) [`fc16a1d`](https://github.com/HugoRCD/shelve/commit/fc16a1df63d11bd348337e247e16d5ec14d092d6) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The app now sends a full Content Security Policy in report-only mode: browsers block nothing yet, and report what the policy would block so it can be enforced once those reports are clean.

- [#846](https://github.com/HugoRCD/shelve/pull/846) [`2c81aa8`](https://github.com/HugoRCD/shelve/commit/2c81aa8218075d971c7ac3e3c09252bae1296a00) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The sign-in and CLI login approval pages can no longer scroll their logo and heading out of view when a field or button is scrolled into view.

- [#835](https://github.com/HugoRCD/shelve/pull/835) [`3fb7e94`](https://github.com/HugoRCD/shelve/commit/3fb7e9401432bf783913e2708cc5f4d714c33078) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Asking for a sign-in code by email no longer fails with a server error on the Postgres driver production uses.

- [#838](https://github.com/HugoRCD/shelve/pull/838) [`bbe7298`](https://github.com/HugoRCD/shelve/commit/bbe7298917d879b64695bd82c7a862c82fef4031) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Request bodies over 4.5 MiB now get a 413 before the server reads them all, on self-hosted servers too, including bodies sent in chunks without a declared length. Vercel already refused them.

- [#849](https://github.com/HugoRCD/shelve/pull/849) [`732c9a9`](https://github.com/HugoRCD/shelve/commit/732c9a9f3ebf9ef899f89f9fe2c86f6e16ec8cf7) Thanks [@HugoRCD](https://github.com/HugoRCD)! - An API key restricted to some projects or environments no longer sees your teammates or their emails in team responses. `members` only holds the owner of the key.

- [#834](https://github.com/HugoRCD/shelve/pull/834) [`e09b9d8`](https://github.com/HugoRCD/shelve/commit/e09b9d824f18d815f0626f36ed46566772f452e1) Thanks [@HugoRCD](https://github.com/HugoRCD)! - CLI login limits are now counted in the database, so every server instance shares them, and sending team invitations is limited per account and per address.

- [#844](https://github.com/HugoRCD/shelve/pull/844) [`022369b`](https://github.com/HugoRCD/shelve/commit/022369b54eaa8cbf178b62e47ac5f6a6ce42d767) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The stats behind the landing page counters are refreshed before the response once they're 5 minutes old, instead of after it, where the refresh timed out on Vercel. The database now counts the rows instead of the app loading every row to count them.

- [#839](https://github.com/HugoRCD/shelve/pull/839) [`dfbccd8`](https://github.com/HugoRCD/shelve/commit/dfbccd8635b37bbe4e7e55eebddcc0b210af576c) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Teams have an API keys tab, where admins and owners see the API keys their members hold for the team, and owners revoke them. A revoked key stops working on the team right away, and keeps working on the member's other teams it reaches.

## 3.5.0

### Minor Changes

- [#817](https://github.com/HugoRCD/shelve/pull/817) [`3d58b89`](https://github.com/HugoRCD/shelve/commit/3d58b89b9322a4c4f255d7f31be3c9c8af904e4c) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Delete audit log entries after 30 days. Self-hosted instances can change the window with `NUXT_PRIVATE_AUDIT_RETENTION_DAYS`, or set it to `0` to keep every entry.

- [#814](https://github.com/HugoRCD/shelve/pull/814) [`1c78853`](https://github.com/HugoRCD/shelve/commit/1c78853f8890077ba08c7bf105789d679a1effb4) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Sign in with Better Auth: GitHub, Google and email codes now create database sessions that can be revoked, and nuxt-auth-utils is removed. Everyone signs in once after this release. Preview deployments can use GitHub and Google login through production with `OAUTH_PROXY_URL` and `OAUTH_PROXY_SECRET`.

### Patch Changes

- [#802](https://github.com/HugoRCD/shelve/pull/802) [`4011f02`](https://github.com/HugoRCD/shelve/commit/4011f023ddbfbb60c522e79823cacc512977db75) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Tighten access checks across sign-in, teams, invitations and integrations.

- [#810](https://github.com/HugoRCD/shelve/pull/810) [`3eb2ee3`](https://github.com/HugoRCD/shelve/commit/3eb2ee35ddcb4a45c4aeed92e0677c8e76d7e848) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Record more sensitive actions in the audit log and keep environment protection after a rename.

- [#813](https://github.com/HugoRCD/shelve/pull/813) [`f384b5a`](https://github.com/HugoRCD/shelve/commit/f384b5a8c7a593c72ee9dddb8ccdec5187ba59fe) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Tighten sign-in and account checks. Self-hosted instances outside Vercel must now set `NUXT_PUBLIC_APP_URL`, and `NUXT_PRIVATE_TRUST_PROXY` when they run behind a reverse proxy.

- [#815](https://github.com/HugoRCD/shelve/pull/815) [`67d7777`](https://github.com/HugoRCD/shelve/commit/67d777787332bea6a70e12b0a4162c422e234933) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Check repository access before pushing secrets to GitHub.

- [#825](https://github.com/HugoRCD/shelve/pull/825) [`8c4f2d1`](https://github.com/HugoRCD/shelve/commit/8c4f2d1823aeea5e0f2bf9722b38868107486226) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Only team admins and owners can read the audit log. Deleting a team now keeps its audit entries until they expire, with an entry recording who deleted the team.

- [#806](https://github.com/HugoRCD/shelve/pull/806) [`3f41bd4`](https://github.com/HugoRCD/shelve/commit/3f41bd429f7c9fb9db28872af96a28a2019f6769) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Read request auth through one `getAuth`/`requireAuth` helper, and keep API token auth on the request instead of a throwaway session, as the first step of the move to Better Auth

- [#818](https://github.com/HugoRCD/shelve/pull/818) [`d3fbef3`](https://github.com/HugoRCD/shelve/commit/d3fbef3fdfe6eaaec42c20d96bda5dec70691705) Thanks [@HugoRCD](https://github.com/HugoRCD)! - API tokens are now API keys, verified by Better Auth's api-key plugin. The `tokens` table becomes `api_keys`, with the plugin's field names. Existing `she_` keys keep working: a migration re-encodes their stored hashes into the plugin's format. Scopes, IP allowlists and audit logs work as before. The page moves to `/user/api-keys`, and `/user/tokens` redirects to it. An expired key is now deleted the first time someone tries to use it.

- [#807](https://github.com/HugoRCD/shelve/pull/807) [`e9fb1ab`](https://github.com/HugoRCD/shelve/commit/e9fb1aba228e83bd249a006e6d2b7d5aa42680c8) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add the Better Auth schema (sessions, verifications, OAuth token columns on accounts, `emailVerified` on users) and mount a Better Auth instance on the existing tables at `/api/auth/*`. Logins still use the current flow.

- [#827](https://github.com/HugoRCD/shelve/pull/827) [`93a9c24`](https://github.com/HugoRCD/shelve/commit/93a9c243049c8decf6c335a4712b3da8ac99603b) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Members can add variables and values, but only team admins and owners can change a value that's already set. A member's push that would change one is refused, and the app shows why.

- [#826](https://github.com/HugoRCD/shelve/pull/826) [`e3a2c86`](https://github.com/HugoRCD/shelve/commit/e3a2c86e53a4857e3b5321c99eac6df81050f2fc) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Send `X-Content-Type-Options: nosniff` with every response, so browsers don't load a response as a script or stylesheet unless Shelve declared it as one.

- [#816](https://github.com/HugoRCD/shelve/pull/816) [`390266f`](https://github.com/HugoRCD/shelve/commit/390266ffc4246ae82225389a1d6783a60a82e455) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Production can now complete GitHub and Google sign-in for preview deployments that use Better Auth's OAuth proxy, when `OAUTH_PROXY_URL` and `OAUTH_PROXY_SECRET` are set. Production's own sign-in is unchanged.

- [#829](https://github.com/HugoRCD/shelve/pull/829) [`df5bfcd`](https://github.com/HugoRCD/shelve/commit/df5bfcd70b2503474b4d3484de1903f73c014d8c) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Shelve now accepts requests from its own URL (`BETTER_AUTH_URL`, or `NUXT_PUBLIC_APP_URL` when it isn't set) without listing it in `NUXT_PRIVATE_ALLOWED_ORIGINS`. Before, an instance on its own domain refused its own pages' requests, such as email sign-in, until that variable listed the domain.

- [#828](https://github.com/HugoRCD/shelve/pull/828) [`de2e7e3`](https://github.com/HugoRCD/shelve/commit/de2e7e3ad880ffcaa8c26c62aae1539bc8b8ee4e) Thanks [@HugoRCD](https://github.com/HugoRCD)! - The profile page has a "Sign out of other devices" button, which ends every other session of your account. The device you use stays signed in, and API keys, including the CLI's, keep working.

## 3.4.2

### Patch Changes

- [#794](https://github.com/HugoRCD/shelve/pull/794) [`044e098`](https://github.com/HugoRCD/shelve/commit/044e09840da27a23228babfeaefb59c2a00fea88) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix the admin Emails tab, which linked to a removed page, and show the Clear cache button on the admin dashboard at every window width

- [#784](https://github.com/HugoRCD/shelve/pull/784) [`f9f5db9`](https://github.com/HugoRCD/shelve/commit/f9f5db95983ad201daab4faee68e31a766565aae) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Update dependencies to pick up upstream security fixes.

- [#790](https://github.com/HugoRCD/shelve/pull/790) [`744d28b`](https://github.com/HugoRCD/shelve/commit/744d28b08cc23b3f0b292b1bf13cc0ba99411a1e) Thanks [@voidhrithik](https://github.com/voidhrithik)! - Fix 500 errors and missing variables on per-environment reads, caused by one environment's filtered list being cached for the whole project

- [#793](https://github.com/HugoRCD/shelve/pull/793) [`34a5bc1`](https://github.com/HugoRCD/shelve/commit/34a5bc146c06efe35d907ae1faf1bcb86bcb1783) Thanks [@voidhrithik](https://github.com/voidhrithik)! - Fix stale variable reads after a write, by reading a project's variables from the database instead of each server instance's own cache

- [#791](https://github.com/HugoRCD/shelve/pull/791) [`00c3457`](https://github.com/HugoRCD/shelve/commit/00c34573eac07cda4eef7ba55da63b266483c5c7) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix sign-in after the nuxt-auth-utils 0.6 upgrade: read the session secret from `NUXT_APP_SECRET`, and keep API token sessions out of the response cookie

- [#793](https://github.com/HugoRCD/shelve/pull/793) [`34a5bc1`](https://github.com/HugoRCD/shelve/commit/34a5bc146c06efe35d907ae1faf1bcb86bcb1783) Thanks [@voidhrithik](https://github.com/voidhrithik)! - Share the server cache between instances in production, and check team membership and role against the database on every request

- [#801](https://github.com/HugoRCD/shelve/pull/801) [`e9403f5`](https://github.com/HugoRCD/shelve/commit/e9403f5e805823c0ef4fcd1ae9a7621895ca5d3d) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Stop team admins from making anyone an owner or changing an owner's role, through member updates, member adds, or invitations.

- [#798](https://github.com/HugoRCD/shelve/pull/798) [`2b9960b`](https://github.com/HugoRCD/shelve/commit/2b9960b5baebc6621687785c44d4723368377aaf) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Update the markdown renderer dependency.

## 3.4.1

### Patch Changes

- [#783](https://github.com/HugoRCD/shelve/pull/783) [`bddc4a5`](https://github.com/HugoRCD/shelve/commit/bddc4a5d409722fc392ac10f70a7d288a56ebd33) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Tighten access checks for API tokens and team routes. Scoped tokens now stay within their team, project, environment and permission restrictions.

- [#773](https://github.com/HugoRCD/shelve/pull/773) [`89d7148`](https://github.com/HugoRCD/shelve/commit/89d7148f83d49e66ef1e7b4a32397d34abc73c42) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Link GitHub and Google logins to the provider account ID instead of the email, so changing your email on GitHub or Google no longer creates a new, empty Shelve account. Show a clearer error when the bot check blocks an email sign-in.

## 3.4.0

### Minor Changes

- [#765](https://github.com/HugoRCD/shelve/pull/765) [`903908f`](https://github.com/HugoRCD/shelve/commit/903908faa84b5e56b2b0ef86251a14b2ba3ae645) Thanks [@voidhrithik](https://github.com/voidhrithik)! - Add projects to the command palette so you can search and jump to any project across your teams.

### Patch Changes

- [#765](https://github.com/HugoRCD/shelve/pull/765) [`903908f`](https://github.com/HugoRCD/shelve/commit/903908faa84b5e56b2b0ef86251a14b2ba3ae645) Thanks [@voidhrithik](https://github.com/voidhrithik)! - Only enforce the BotID check on production, so OTP sign-in works on preview deployments.

- [#757](https://github.com/HugoRCD/shelve/pull/757) [`f9cfe6e`](https://github.com/HugoRCD/shelve/commit/f9cfe6e6d86f8e304f5354d7b47d862bf2393ea5) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Align nested project API handlers with the team from the URL path and tighten bulk project mutations.

## 3.3.0

### Minor Changes

- [#754](https://github.com/HugoRCD/shelve/pull/754) [`f247f0c`](https://github.com/HugoRCD/shelve/commit/f247f0c66eec6d40378ccec8fa490a1bf79e5e9d) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Improve audit log UX with enriched API responses, timeline UI, expanded event coverage, and human-readable token scope labels.

- [#756](https://github.com/HugoRCD/shelve/pull/756) [`13840b5`](https://github.com/HugoRCD/shelve/commit/13840b5f43d3ce786ea9ca785bfd0ae53ec3ffd3) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add browser-based device login for the CLI (`shelve login` opens Shelve to approve; auto-creates a revocable CLI API token). Keeps `SHELVE_TOKEN`, `--token`, and `--with-token` for CI and manual tokens. Login and authorize pages show CLI-specific messaging when redirecting from the device flow.

## 3.2.0

### Minor Changes

- [#752](https://github.com/HugoRCD/shelve/pull/752) [`787cf07`](https://github.com/HugoRCD/shelve/commit/787cf07edc88d16c9cb7037078f52bb00162aba3) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add sync policies for push/pull conflict handling, `shelve diff` and `shelve sync`, server-side protected environments on projects, and consolidate published agent skills into a single comprehensive `shelve` skill (remove `shelve-app`).

## 3.1.0

### Minor Changes

- [#739](https://github.com/HugoRCD/shelve/pull/739) [`1a0fd9d`](https://github.com/HugoRCD/shelve/commit/1a0fd9db936e6376d095b30ccd96e48f161fc1ba) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Two related UI improvements around the v5 security surface.

  **Tokens**

  - Token creation now exposes the full scope surface that the backend already supports: restrict a token to specific **teams**, **projects**, and **environments** via cascading multi-select pickers, and add an **IP allowlist** (CIDR ranges) with inline validation.
  - A clear "unscoped token" warning when no restriction is applied.
  - The tokens table shows what each token is actually scoped to (teams / projects / envs / CIDRs counts) instead of a generic "scoped" badge.
  - The popover form was replaced with a roomier modal so the new options have space to breathe. `Token.allowedCidrs` is now part of the public `Token` type.

  **Audit logs**

  - Color-coded action badges (create=success, delete=error, update / token._ = warning, auth._ = info) and resource icons (variable / environment / project / token / …).
  - Actor badges include a matching icon (`user`, `key-round`, `cpu`).
  - IP rendered as a monospace pill.
  - The very long raw `User-Agent` string is parsed to a friendly client label (e.g. `Shelve CLI 5.0.0`, `Chrome 147 · macOS`, `Node.js`, `curl 8.6.0`) with the full UA available on hover.
  - New per-row metadata popover (`{}` icon) showing the full JSON payload for that event, instead of having no way to inspect it.
  - Empty state and centered "Load more" button.

## 3.0.1

### Patch Changes

- [#735](https://github.com/HugoRCD/shelve/pull/735) [`7967ea5`](https://github.com/HugoRCD/shelve/commit/7967ea565728082f69b044dd757e92e633fd1242) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add test coverage for the v5 token + auth surface: token generation and hashing invariants, `requireTokenScope` permission / team / project / environment matching, the tokens REST API (plaintext returned once, list hides secrets, bearer auth, cookie deprecation headers, read-only scope enforcement, expiry, revocation), and the `/audit-logs` endpoint (filtering + pagination). The CLI E2E flow now passes `--yes` to `pull` so it stays non-interactive when the harness runs inside an AI-agent environment.

## 3.0.0

### Major Changes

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

### Minor Changes

- [#733](https://github.com/HugoRCD/shelve/pull/733) [`658ebf1`](https://github.com/HugoRCD/shelve/commit/658ebf1e548a9e96998e71ddae8e54af1c24eddc) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Add audit logs and per-project envelope encryption.

  **Audit logs**

  - New `audit_logs` table records sensitive actions (token create/delete, variables read/write, environment/project mutations) with actor type/id, action, resource, IP, user agent, and arbitrary metadata. The `logAudit` helper swallows errors so logging never blocks the main request.
  - New `GET /api/teams/[slug]/audit-logs` with cursor pagination and an `action` filter.
  - New "Audit logs" tab in the team settings UI displays the stream with filters and pagination.

  **Envelope encryption (DEK per project)**

  - Each project gains an optional `encryptedDek` column. On the first write, a random 256-bit Data Encryption Key is generated, sealed with the platform Key Encryption Key (`useRuntimeConfig().private.encryptionKey`), and persisted alongside the project. Variables are then encrypted with the per-project DEK.
  - Variables created before the upgrade keep working: decryption tries the project DEK first, then transparently falls back to the KEK. No data migration required.
  - Sets up the foundations for per-project key rotation and BYOK without rewriting all variable ciphertexts at once.

### Patch Changes

- [#732](https://github.com/HugoRCD/shelve/pull/732) [`4c3fa8d`](https://github.com/HugoRCD/shelve/commit/4c3fa8d0dccff69aababbb3db5c2e562ba6322a7) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix `she_…undefined…` tokens: the Crockford base32 alphabet was missing two
  symbols (only 30 chars instead of 32), so two random bits per token mapped to
  `undefined` and ended up baked into the literal token string. Switched to the
  standard 32-char Crockford alphabet (`0-9` + `A-Z` minus `I/L/O/U`).

  Tokens generated before this fix (with `undefined` baked in) keep working —
  the hash is deterministic against whatever string was issued — but you should
  rotate them: they're shorter than advertised in entropy and noticeably ugly.

- [#729](https://github.com/HugoRCD/shelve/pull/729) [`5496a3b`](https://github.com/HugoRCD/shelve/commit/5496a3bcdd34eba0a3a57a52d2103a9402807723) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Fix the Vue warning `[Vue warn]: Missing required prop: "name"` when sending
  the welcome email: the template declared a required `name` prop but the
  `EmailService` passes `username` and `redirectUrl`. Aligned the props with
  what the service actually sends, and wired `redirectUrl` into the call-to-
  action button (it was hardcoded to `https://app.shelve.cloud` before).

- [#725](https://github.com/HugoRCD/shelve/pull/725) [`36f498f`](https://github.com/HugoRCD/shelve/commit/36f498f073acc41af97dc85c2ef3efee2007e478) Thanks [@HugoRCD](https://github.com/HugoRCD)! - Improve variable creation form UX: cap textarea height, add visual separation between entries, and reposition controls
