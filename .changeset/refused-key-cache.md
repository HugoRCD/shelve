---
"@shelve/cli": patch
---

`shelve run` no longer starts your command from its offline cache when Shelve refuses the API key, for example after you revoked it. It fails and deletes the cache of that environment. The cache still works when Shelve can't be reached.
