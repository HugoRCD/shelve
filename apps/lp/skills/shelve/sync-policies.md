# Sync policies (CLI)

Full docs: https://shelve.cloud/docs/cli/sync-policies

Control **who wins** when local `.env` and Shelve diverge.

## `shelve.json` example

```json
{
  "sync": {
    "protectedEnvironments": ["production", "preview"],
    "default": { "onPushConflict": "overwrite", "pullMode": "replace" },
    "environments": {
      "development": { "sourceOfTruth": "local", "onPushConflict": "overwrite" },
      "production": { "sourceOfTruth": "remote", "allowPush": false, "pullMode": "merge" }
    }
  }
}
```

## Fields

| Field | Values | Effect |
|-------|--------|--------|
| `sourceOfTruth` | `remote` \| `local` | `shelve sync`: pull vs push |
| `onPushConflict` | `overwrite` \| `skip` \| `fail` \| `prompt` | When remote value differs from local |
| `pullMode` | `replace` \| `merge` | `merge` keeps local-only keys |
| `allowPush` | `boolean` | `false` → `PUSH_BLOCKED`; also refused by the server when set in the project policy |
| `allowPull` | `boolean` | `false` → `PULL_BLOCKED` from `pull` and `sync`: no values written to `.env` |
| `protectedEnvironments` | `string[]` | Sets `allowPush: false` for those envs |

Server project policy **cannot be relaxed** from local config (stricter `allowPush: false` wins).

`allowPull: false` only keeps values out of `.env` files. It doesn't stop reads: `shelve run` (which also writes its encrypted offline cache), `shelve diff --show-values` (changed keys only), the app and the API still return the values. Don't treat it as access control; an API key scoped to specific environments is.

## Commands

```bash
shelve diff --env staging
shelve push --env staging
shelve sync --dry-run --env production
```

## Env overrides

- `SHELVE_SYNC_ALLOW_PUSH=0` — disable all pushes
- `SHELVE_SYNC_ALLOW_PULL=0` — no `.env` writes from `pull` or `sync`
