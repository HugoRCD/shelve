---
"@shelve/app": patch
---

The stats behind the landing page counters are refreshed before the response once they're 5 minutes old, instead of after it, where the refresh timed out on Vercel. The database now counts the rows instead of the app loading every row to count them.
