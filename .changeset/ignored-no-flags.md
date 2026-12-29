---
"@shelve/cli": patch
---

`shelve login --no-browser` now works. The flag was ignored before, so the CLI still opened your browser. `shelve login --help` shows that spelling instead of `--noBrowser`, which keeps working.

`shelve run --no-cache` now works. The flag was ignored before, so the CLI still read and wrote the cache. The first successful run in each project and environment deletes the file that older versions wrote anyway. Combining the flag with `--offline` is now an error.

`shelve run --cache-ttl 0` now means that the CLI never falls back to the cache. It used to accept a cache of any age.
