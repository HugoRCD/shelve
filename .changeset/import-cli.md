---
"@shelve/cli": minor
---

`shelve import ~/code` finds the `.env` files in a folder and adds what Shelve lacks, to the right projects and environments. When several projects use the same value, you can share it with the team instead of copying it. It only adds to a project your team already has when you select it or pass `--into`, and it leaves out names that make programs load code, such as `NODE_OPTIONS`. It never replaces a value, prints names only, and leaves your files as they are.
