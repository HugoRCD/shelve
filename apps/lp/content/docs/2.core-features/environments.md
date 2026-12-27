---
title: Environments
description: Learn more about environments in Shelve
---

![environments](/docs/environments.png)

Environments are a way to group variables by context. You can create environments for different stages of your application like development, staging, production for example. Each environment can have its own set of variables, which allows you to manage your configurations more efficiently.

You can create as many environments as you want. To create an environment, click on the `New Environment` button, give it a name (e.g., `preview`, `feat/218`, `staging`, `production`), and click on the `Create` button. The name must be unique across all environments. Creating an environment will automatically add a field to set a variable value for this environment.

## Mark an environment as production

[Personal secrets](/docs/core-features/shared-secrets) never apply in production, and only an admin or owner can [let an agent read it](/docs/core-features/trusted-agents) from a link. Shelve marks the `production` environment of a new team for you. For any other one, an admin or owner checks **This is production** when they create or edit the environment. The name doesn't matter, and renaming the environment keeps the mark.

When a member adds the team's first personal secret, admins and owners see a warning that lists the environments nobody marked. Mark the production ones, or confirm that none is. Shelve asks once per team, and doesn't ask about `development` and `preview`.

## Delete an environment

::caution
You can delete an environment but be careful, this action is irreversible and will delete all variables associated with this environment.
::
