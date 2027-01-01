import { beforeEach, expect, test, vi } from 'vitest'

const send = vi.hoisted(() => vi.fn(() => Promise.resolve({ data: { id: 'email_1' }, error: null })))

vi.mock('resend', () => ({
  Resend: class {

    emails = { send }
  
  },
}))
vi.mock('@vue-email/render', () => ({ render: () => Promise.resolve('<p>Welcome</p>') }))
vi.mock('~~/server/emails/welcomeEmail.vue', () => ({ default: {} }))
vi.mock('~~/server/emails/verifyOtp.vue', () => ({ default: {} }))
vi.mock('~~/server/emails/teamInvitation.vue', () => ({ default: {} }))

const resendModule = await import('../../server/services/resend')

async function signUp(signupNotificationEmail: string) {
  vi.stubGlobal('useRuntimeConfig', () => ({
    private: { resendApiKey: 're_test', senderEmail: 'noreply@self-hosted.dev', signupNotificationEmail },
  }))
  await new resendModule.EmailService().sendWelcomeEmail('alice@example.com', 'alice', 'https://self-hosted.dev')
  return (send.mock.calls as unknown as [{ to: string[], text?: string }][]).map(([{ to, text }]) => ({ to, text }))
}

beforeEach(() => {
  send.mockClear()
})

test('a sign-up emails only the new user by default', async () => {
  expect(await signUp('')).toEqual([{ to: ['alice@example.com'], text: undefined }])
})

test('a sign-up also notifies the configured address', async () => {
  expect(await signUp('owner@self-hosted.dev')).toEqual([
    { to: ['alice@example.com'], text: undefined },
    { to: ['owner@self-hosted.dev'], text: 'New user registered: alice - alice@example.com' },
  ])
})
