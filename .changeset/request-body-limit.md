---
"@shelve/app": patch
---

Request bodies over 4.5 MiB now get a 413 before the server reads them all, on self-hosted servers too, including bodies sent in chunks without a declared length. Vercel already refused them.
