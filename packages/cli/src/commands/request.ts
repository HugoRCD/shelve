import { defineCommand } from 'citty'
import { GLOBAL_CLI_ARGS } from '../constants'
import { AgentApprovalService, AgentAuthService, EnvironmentService, EnvService, ProjectService } from '../services'
import { CliError } from '../services/api-error'
import { cliIntro, cliSuccess, loadShelveConfig } from '../utils'
import { readExampleNames } from '../utils/env-file'

export default defineCommand({
  meta: {
    name: 'request',
    description: 'Ask a person to add missing secrets with a link. Pass their names, never values.',
  },
  args: {
    // Declared here too, so a name that follows one of them isn't read as its value.
    ...GLOBAL_CLI_ARGS,
    env: {
      type: 'string',
      description: 'environment that needs the secrets',
      required: false,
    },
  },
  async run({ args }) {
    const config = await loadShelveConfig()
    const given = args._.map(name => config.autoUppercase ? name.toUpperCase() : name)
    const names = [...new Set(given.length ? given : readExampleNames(config))]
    if (!names.length) {
      throw new CliError('No secret to ask for.', 'MISSING_INPUT', undefined, 'Pass names, such as `shelve request STRIPE_KEY`.')
    }
    const env = args.env || config.defaultEnv
    cliIntro(`Asking for ${names.join(', ')}`)

    await AgentApprovalService.requestSecrets(config, names, await AgentAuthService.mintToken(config.url))

    const { slug } = config
    const project = await ProjectService.getProjectByName(config.project, slug, false, false)
    const { id: environmentId } = await EnvironmentService.getEnvironment(slug, env)
    const variables = await EnvService.getEnvVariables({ project, environmentId, slug, shared: true })
    const missing = names.filter(name => !variables.some(({ key }) => key === name))
    cliSuccess(
      { env, added: names.filter(name => !missing.includes(name)), missing },
      missing.length ? `Approved, but still missing: ${missing.join(', ')}` : 'Approved. `shelve run` now passes them to your command.',
      'request',
    )
  },
})
