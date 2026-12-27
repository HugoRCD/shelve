import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { isCancel, multiselect } from '@clack/prompts'
import { defineCommand } from 'citty'
import { GLOBAL_CLI_ARGS } from '../constants'
import { CliError } from '../services/api-error'
import { CredentialsService } from '../services/credentials'
import { findProject, findShareable, ImportService, withoutShared, type ShareableSecret, type SkippedImport } from '../services/import'
import { askBoolean, cliCancel, cliInfo, cliIntro, cliSuccess, isAgentShell, isJson, isNonInteractive, loadShelveConfig, shouldSkipConfirm } from '../utils'

const splitNames = (names?: string): string[] | undefined => names?.split(',').map(name => name.trim()).filter(Boolean)

/** Only decides what is checked first in the prompt */
const SECRET_NAME_RE = /KEY|TOKEN|SECRET|PASSWORD|DSN/i

async function pick<T>(message: string, items: T[], describe: (item: T) => { label: string, hint: string }, checked: (item: T) => boolean): Promise<T[]> {
  const picked = await multiselect({
    message,
    options: items.map((item, value) => ({ value, ...describe(item) })),
    initialValues: [...items.keys()].filter(index => checked(items[index]!)),
    required: false,
  })
  if (isCancel(picked)) cliCancel('Import cancelled.')
  return picked.map(index => items[index]!)
}

function describeSkipped({ path, project, env, keys, reason }: SkippedImport): string {
  const place = path ?? `${project} (${env})`
  return keys ? `${place}: ${keys.join(', ')} (${reason})` : `${place}: ${reason}`
}

export default defineCommand({
  meta: {
    name: 'import',
    description: 'Find the .env files in a folder and add what Shelve lacks. Never replaces a value.',
  },
  args: {
    // Declared here too, so a folder that follows one of them isn't read as its value.
    ...GLOBAL_CLI_ARGS,
    dir: {
      type: 'positional',
      description: 'folder to search, such as ~/code',
      default: '.',
      required: false,
    },
    slug: {
      type: 'string',
      description: 'team that gets the secrets',
      required: false,
    },
    env: {
      type: 'string',
      description: 'environment for .env and .env.local files (default: defaultEnv, or development)',
      required: false,
    },
    into: {
      type: 'string',
      description: 'existing projects to add to without asking, separated by commas',
      required: false,
    },
    share: {
      type: 'string',
      description: 'names to share with the team instead of copying into each project, separated by commas',
      required: false,
    },
    'dry-run': {
      type: 'boolean',
      description: 'show what would be added, and change nothing',
      default: false,
    },
  },
  async run({ args }) {
    const root = resolve(args.dir)
    if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
      throw new CliError(`${args.dir} is not a folder.`, 'INVALID_INPUT')
    }
    const config = await loadShelveConfig()
    // The access an agent can ask for is read-only and covers one project, so asking for it would lead nowhere.
    if (!config.token && isAgentShell()) {
      throw new CliError('Importing needs the user\'s own login.', 'AUTH_REQUIRED', undefined, 'Ask the user to run `shelve import` in their terminal.')
    }
    const canAsk = !isNonInteractive() && !shouldSkipConfirm() && !isJson()
    // The current folder can be a cloned repository, and its server would get the files of every other project.
    if (!canAsk) CredentialsService.assertChosenServer(config.url, 'send it your secrets')
    else if (!CredentialsService.isDefaultServer(config.url)) {
      await askBoolean(`This folder's shelve.json sends your secrets to ${config.url}, which isn't your usual Shelve server. Do you trust it?`)
    }

    cliIntro(`Looking for .env files in ${root}`)
    const slug = await ImportService.getTeamSlug(args.slug || config.slug)
    const environments = await ImportService.getEnvironments(slug)
    if (args.env && !environments.some(({ name }) => name === args.env)) {
      throw new CliError(`The team has no environment called ${args.env}.`, 'NOT_FOUND')
    }
    const found = await ImportService.findFiles(root, {
      slug,
      url: config.url,
      env: args.env,
      environments,
      autoUppercase: config.autoUppercase,
    })

    const projects = await ImportService.getProjects(slug)
    const into = new Set(splitNames(args.into)?.map((name) => {
      const project = findProject(projects, name)
      if (!project) throw new CliError(`The team has no project called ${name}.`, 'NOT_FOUND')
      return project.id
    }))
    const needsConsent = (name: string): boolean => {
      const project = findProject(projects, name)
      return !!project && !into.has(project.id)
    }

    let { files } = found
    if (canAsk && files.length) {
      files = await pick('Which files do you want to import?', files, ({ path, project, environment, variables }) => ({
        label: `${path} → ${project} (${environment.name})`,
        hint: `${variables.length} variable(s)${needsConsent(project) ? ', adds to your existing project' : ''}`,
      }), ({ project }) => !needsConsent(project))
    }

    const { targets, teamSecrets, skipped } = files.length
      ? await ImportService.plan(slug, files, { projects, canAddTo: ({ name }) => canAsk || !needsConsent(name) })
      : { targets: [], teamSecrets: [], skipped: [] }
    skipped.unshift(...found.skipped)

    const shareable = findShareable(targets, teamSecrets)
    const asked = splitNames(args.share)
    const unknown = asked?.filter(name => !shareable.some(({ key }) => key === name))
    if (unknown?.length) {
      throw new CliError(
        `Can't share ${unknown.join(', ')}.`,
        'INVALID_INPUT',
        undefined,
        'Only a new secret with the same value in several projects can be shared.',
      )
    }
    let shared: ShareableSecret[] = shareable.filter(({ key }) => asked?.includes(key))
    if (canAsk && !asked && shareable.length) {
      shared = await pick(
        'These have the same value in several projects. Which ones does the team share, so you change them once?',
        shareable,
        ({ key, projects }) => ({ label: key, hint: projects.join(', ') }),
        ({ key }) => SECRET_NAME_RE.test(key),
      )
    }

    if (skipped.length) cliInfo(`Left out:\n${skipped.map(describeSkipped).join('\n')}`)

    const own = withoutShared(targets, shared)
    const created = [...new Set(targets.filter(({ project }) => !project).map(({ name }) => name))]
    const result = {
      dryRun: args['dry-run'],
      team: slug,
      created,
      added: own.map(({ name, environment, variables }) => ({ project: name, env: environment.name, keys: [...variables.keys()] })),
      shared: shared.map(({ key, projects, values }) => ({ key, projects, envs: values.map(({ environment }) => environment.name) })),
      shareable: shareable.filter(secret => !shared.includes(secret)).map(({ key, projects }) => ({ key, projects })),
      skipped,
    }
    if (!targets.length) {
      cliSuccess(result, 'Nothing to import.', 'import')
      return
    }

    const copied = teamSecrets.filter(({ key }) => own.some(({ variables }) => variables.has(key))).map(({ key }) => key)
    cliInfo([
      ...result.added.map(({ project, env, keys }) => `${project} (${env}): ${keys.join(', ')}`),
      ...result.shared.map(({ key, projects, envs }) => `Shared by ${projects.join(', ')} (${envs.join(', ')}): ${key}`),
      ...created.length ? [`New projects: ${created.join(', ')}`] : [],
      ...copied.length ? [`The team already has ${copied.join(', ')}. These projects get their own value, unless you link them in Team → Secrets first.`] : [],
      ...result.shareable.length && !canAsk ? [`Same value in several projects: ${result.shareable.map(({ key }) => key).join(', ')}. Pass --share to keep one for the team.`] : [],
    ].join('\n'))
    if (args['dry-run']) {
      cliSuccess(result, 'Nothing was changed. Run it again without --dry-run to import.', 'import')
      return
    }

    const count = result.added.reduce((total, { keys }) => total + keys.length, 0) + shared.length
    await askBoolean(`Add ${count} secret(s) to the team ${slug} on ${new URL(config.url).host}?`)
    await ImportService.save(slug, targets, shared)
    cliSuccess(result, `Imported ${count} secret(s). Your files are unchanged: delete them once \`shelve run\` starts your apps.`, 'import')
  },
})
