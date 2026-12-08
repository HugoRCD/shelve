import { z } from 'zod'
import { TeamRole } from '@types'

const createVariablesSchema = z.object({
  autoUppercase: z.boolean().optional(),
  environmentIds: z.array(z.number({
    error: 'Environment ID is required',
  })).min(1),
  variables: z.array(z.object({
    key: z.string({
      error: 'Variable key is required',
    }).min(1).trim(),
    value: z.string({
      error: 'Variable value is required',
    }).min(1).trim(),
    description: z.string().max(500).trim().optional(),
  })).min(1).max(100),
  syncWithGitHub: z.boolean().optional(),
})

export default eventHandler(async (event) => {
  const { team, project, member } = await requireUserTeamProject(event, { projectWide: false })
  const body = await readValidatedBody(event, createVariablesSchema.parse)

  await assertPushAllowedForEnvironmentIds(body.environmentIds, team.id, project.id)

  for (const environmentId of body.environmentIds) {
    await requireApiKeyScope(event, {
      teamId: team.id,
      projectId: project.id,
      environmentId,
      permission: 'write',
    })
  }

  const variablesService = new VariablesService(event)

  // Members add variables and values; changing a value that's already set takes an admin.
  if (member.role === TeamRole.MEMBER) {
    const changed = await variablesService.findChangedValues({ projectId: project.id, autoUppercase: body.autoUppercase, environmentIds: body.environmentIds, variables: body.variables })
    if (changed.length) {
      throw createError({
        statusCode: 403,
        statusMessage: `Only team admins can change existing values, and these keys already have a different value: ${changed.join(', ')}`,
      })
    }
  }

  await variablesService.createVariables(event, {
    projectId: project.id,
    autoUppercase: body.autoUppercase,
    environmentIds: body.environmentIds,
    variables: body.variables.map(variable => ({
      key: variable.key,
      value: variable.value,
      description: variable.description,
    })),
    syncWithGitHub: body.syncWithGitHub,
  })

  variablesService.incrementStatAsync(team.id, 'push')

  await logAudit(event, {
    teamId: team.id,
    action: 'variables.create',
    resourceType: 'project',
    resourceId: project.id,
    metadata: {
      keys: body.variables.map(v => v.key),
      environmentIds: body.environmentIds,
      projectName: project.name,
      syncWithGitHub: body.syncWithGitHub === true,
    },
  })

  return {
    statusCode: 201,
    message: 'Variables created successfully',
  }
})
