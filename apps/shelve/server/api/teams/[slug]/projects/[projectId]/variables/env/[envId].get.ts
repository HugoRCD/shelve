import { z } from 'zod'
import type { EnvVarExport } from '@types'

const querySchema = z.object({
  // Only for callers that run code with the values. `push`, `pull` and `diff` compare and copy the project's own.
  shared: z.stringbool().default(false),
})

/** The values of a project's environment, along with those its team shares and the caller's own when `shared` is set. */
export default eventHandler(async (event) => {
  const { team, project } = await requireUserTeamProject(event, { projectWide: false })
  const { envId } = await getValidatedRouterParams(event, z.object({
    envId: z.coerce.number({
      error: 'Environment ID is required',
    }).int().positive(),
  }).parse)

  const { shared } = await getValidatedQuery(event, querySchema.parse)

  await requireApiKeyScope(event, {
    teamId: team.id,
    projectId: project.id,
    environmentId: envId,
    permission: 'read',
  })

  const variablesService = new VariablesService(event)
  const environmentName = await getEnvironmentName(envId, team.id)

  await logAudit(event, {
    teamId: team.id,
    action: 'variables.read',
    resourceType: 'environment',
    resourceId: envId,
    metadata: {
      projectId: project.id,
      projectName: project.name,
      environmentName,
    },
  })

  variablesService.incrementStatAsync(team.id, 'pull')
  const result = await variablesService.getVariables(project.id, envId)

  if (!result) throw createError({ statusCode: 404, statusMessage: `Variables not found for project ${project.id} and environment ${envId}` })

  const decryptedVariables = await variablesService.decryptVariables(result)

  const variables: EnvVarExport[] = decryptedVariables.map((variable) => {
    const value = variable.values.find((value) => value.environmentId === envId)
    return {
      key: variable.key,
      value: value!.value,
      description: variable.description || undefined,
      group: variable.group
        ? { name: variable.group.name, description: variable.group.description }
        : undefined,
    }
  })

  const own = variables.filter((variable) => variable.value !== '')
  if (!shared) return own

  const personal = (await getApiKeyScopes(event))?.personalSecrets
  const inherited = await readSharedSecrets(event, { team, project, environment: { id: envId } }, personal)
  // The closest value wins: yours, then the project's, then the team's.
  return [...new Map([...inherited.team, ...own, ...inherited.personal].map(variable => [variable.key, variable])).values()]
})
