import { z } from 'zod'
import { TeamRole } from '@types'
import type { H3Event } from 'h3'
import type { RateLimit } from '~~/server/utils/rate-limit'

/** Each invitation sends an email, so the sender's account and address each get an hourly budget. */
const INVITATIONS_PER_ACCOUNT: RateLimit = { max: 25, windowMs: 60 * 60 * 1000 }
const INVITATIONS_PER_IP: RateLimit = { max: 50, windowMs: 60 * 60 * 1000 }

const createInvitationSchema = z.object({
  email: z.email('Invalid email address').trim(),
  role: z.enum(TeamRole).default(TeamRole.MEMBER)
})

export default eventHandler(async (event: H3Event) => {
  const slug = await getTeamSlugFromEvent(event)
  const { user, team, member } = await requireUserTeam(event, slug, { minRole: TeamRole.ADMIN })

  const { email, role } = await readValidatedBody(event, createInvitationSchema.parse)
  validateRoleAssignment(member, role)
  await enforceRateLimit(`invitation:user:${user.id}`, INVITATIONS_PER_ACCOUNT, 'Too many invitations sent.')
  await enforceRateLimit(`invitation:ip:${getClientIp(event) ?? 'unknown'}`, INVITATIONS_PER_IP, 'Too many invitations sent.')
  // Before the invitation is stored, so a missing app URL leaves nothing behind.
  const appOrigin = getAppOrigin(event)

  const invitation = await new InvitationsService().createInvitation({
    teamId: team.id,
    slug: team.slug,
    email,
    role,
    invitedById: user.id,
  })

  // Send invitation email
  const inviteUrl = `${appOrigin}/invite/${invitation.token}`

  await new EmailService(event).sendInvitationEmail({
    email,
    teamName: team.name,
    inviterName: user.username,
    role,
    inviteUrl,
  })

  await logAudit(event, {
    teamId: team.id,
    action: 'team.member.invite',
    resourceType: 'user',
    metadata: { email, role },
  })

  return invitation
})
