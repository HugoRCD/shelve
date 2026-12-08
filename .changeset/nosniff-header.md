---
"@shelve/app": patch
---

Send `X-Content-Type-Options: nosniff` with every response, so browsers never treat a response as a different content type than the one Shelve declares.
