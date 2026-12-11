---
"@shelve/app": patch
---

The app now sends a full Content Security Policy in report-only mode: browsers block nothing yet, and report what the policy would block so it can be enforced once those reports are clean.
