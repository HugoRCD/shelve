---
"@shelve/cli": patch
---

The `allowPull` description in `schema.json` now says what it does: it stops `shelve pull` and `shelve sync` from writing an environment's values to the `.env` file, and doesn't stop `shelve run` or the API from reading them.
