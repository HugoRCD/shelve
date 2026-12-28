---
"@shelve/cli": patch
---

`shelve run` no longer starts your command from its offline cache when Shelve refuses the API key, for example after you revoked it. It fails and deletes the cache of that key for the environment. The cache still works when Shelve can't be reached, unless its date is in the future because the clock was ahead.

Each API key now has its own cache file, so a refused key doesn't delete the cache of another one. After updating, run `shelve run` online once in each project and environment. Until then, neither `--offline` nor the automatic fallback has a cache to use. If you also use an older CLI on the same machine, it loses its offline copy whenever the new version runs.

After each successful fetch, `shelve run` also deletes the cache files that it hasn't used for 30 days, unless you pass `--no-cache`.
