---
"@shelve/app": patch
---

Send `X-Content-Type-Options: nosniff` with every response, so browsers don't load a response as a script or stylesheet unless Shelve declared it as one.
