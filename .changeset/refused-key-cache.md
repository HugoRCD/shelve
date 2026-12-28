---
"@shelve/cli": patch
---

`shelve run` no longer starts your command from its offline cache when Shelve refuses the API key, for example after you revoked it. It fails and deletes the cache of that key for the environment. The cache still works when Shelve can't be reached.

Each API key now has its own cache file, so a refused key doesn't delete the cache of another one. After updating, run `shelve run` online once before using `--offline`.

After each successful fetch, `shelve run` also deletes the cache files that nothing has used for 30 days.
