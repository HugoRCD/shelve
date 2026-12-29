import { z } from 'zod'
import { AuthType, Role } from '@types'

export const userSchema = z.object({
  id: z.number(),
  username: z.string().min(3).max(50),
  email: z.email(),
  avatar: z.string(),
  role: z.enum(Role),
  authType: z.enum(AuthType),
  onboarding: z.boolean(),
  cliInstalled: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const apiKeyScopesSchema = z.object({
  teamIds: z.array(z.number().int().positive()).optional(),
  projectIds: z.array(z.number().int().positive()).optional(),
  environmentIds: z.array(z.number().int().positive()).optional(),
  permissions: z.array(z.enum(['read', 'write'])).min(1),
})

export const secretKeySchema = z.string().trim().max(50).regex(/^[A-Z_]\w*$/i, 'Use letters, digits and underscores')

export const secretValueSchema = z.string().trim().min(1).max(4000)

export const teamSecretSchema = z.object({
  projectIds: z.array(z.number().int().positive()).max(500).transform(ids => [...new Set(ids)]),
  values: z.array(z.object({ environmentId: z.number().int().positive(), value: secretValueSchema.nullable() })).max(100)
    .refine(values => new Set(values.map(({ environmentId }) => environmentId)).size === values.length, 'Each environment takes one value'),
})

export const idParamsSchema = z.object({
  id: z.coerce.number({
    error: 'ID is required',
  }).int().positive()
})

export const variableIdParamsSchema = z.object({
  variableId: z.coerce.number({
    error: 'Variable ID is required',
  }).int().positive()
})

export const projectIdParamsSchema = z.object({
  projectId: z.coerce.number({
    error: 'Project ID is required',
  }).int().positive(),
})

export const groupIdParamsSchema = z.object({
  groupId: z.coerce.number({
    error: 'Group ID is required',
  }).int().positive(),
})
