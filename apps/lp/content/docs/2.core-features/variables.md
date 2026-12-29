---
title: Variables
description: Learn more about variables in Shelve
---

Variables are key-value pairs that store environment configurations and secrets. You can create variables for different environments like development, staging, production or even custom environments. Understanding how to effectively manage these variables is crucial for maintaining a secure and efficient development workflow.

A variable belongs to one project. To share a value between projects or keep one for yourself, see [Team and personal secrets](/docs/core-features/shared-secrets).

## Creating Variables

### Variables Form

To open the form, click **Add variables** on the project page. It creates variables for several environments at the same time. To import variables, click **Import .env**, drop a `.env` file on the form, or paste its content. Shelve removes comments, empty lines, and quotes. To copy or download the variables of an environment, open the **…** menu next to **Add variables**.

Working with variable names is made easier through several thoughtful features. As you type, the form automatically converts your keys to uppercase, following the common convention for environment variables. You'll also find a prefix button that helps you maintain consistency with framework-specific prefixes like `NUXT_PRIVATE_` or `REACT_APP_`. For generating secure values, especially useful for passwords or tokens, the Value Generator button provides random strings that meet your security requirements.

### Variable Item

![variable-item](/docs/variable-item.png)

Each variable in Shelve is designed to provide clear visibility and easy access to its information. Variables are rows, and environments are columns. A hatched cell means that the variable has no value in that environment. Click it to add one. Click any other cell to copy the variable for that environment. Open the row to see and edit the values. Values are masked by default to protect sensitive information, but you can easily reveal them using the `eye` icon when needed.

The copy functionality goes beyond simple value copying. While you can copy individual fields, you can also copy the entire variable string in the format `KEY=value` by clicking on the environment name. This becomes particularly useful when you need to quickly share or transfer variables between projects.

One of the most valuable features is the environment indicator system. These indicators provide an immediate visual understanding of where each variable is set. When managing large projects with multiple environments, this becomes invaluable for ensuring consistency and identifying potential missing configurations.

## Variables Selector

<video src="/docs/variable-selector.mp4" autoplay loop muted></video>

To select several variables, check the box on each row. Once selected, you can perform bulk actions like copying, deleting, or sending them to Github Secrets if you've connected your project to a repository and install a [Github App](/docs/integrations/github) to synchronize your secrets with Github Secrets.
