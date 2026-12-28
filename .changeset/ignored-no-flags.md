---
"@shelve/cli": patch
---

`shelve login --no-browser` now works. The flag was ignored before, so the CLI still opened your browser. `shelve login --help` shows that spelling instead of `--noBrowser`, which keeps working.

`shelve run --no-cache` now works. The flag was ignored before, so the CLI still read and wrote the cache.
