<script setup lang="ts">
import { InvitationStatus, TeamRole } from '@types'

definePageMeta({
  layout: 'auth',
})

const route = useRoute()
const router = useRouter()
const token = route.params.token as string

const { loggedIn, user } = useAuth()
const { title, auth: { isGithubEnabled, isGoogleEnabled, isEmailEnabled } } = useAppConfig()

const { data: invitation, status, error } = await useFetch(`/api/invitations/${token}`, {
  key: `invitation-${token}`,
})

const accepting = ref(false)
const declining = ref(false)

const isExpired = computed(() => {
  if (!invitation.value) return false
  return invitation.value.status === InvitationStatus.EXPIRED ||
    new Date(invitation.value.expiresAt) < new Date()
})

const isAlreadyUsed = computed(() => {
  if (!invitation.value) return false
  return invitation.value.status !== InvitationStatus.PENDING
})

const emailMismatch = computed(() => {
  if (!loggedIn.value || !user.value || !invitation.value) return false
  return user.value.email.toLowerCase() !== invitation.value.email.toLowerCase()
})

const roleLabel = computed(() => {
  if (!invitation.value) return ''
  switch (invitation.value.role) {
    case TeamRole.OWNER:
      return 'Owner'
    case TeamRole.ADMIN:
      return 'Admin'
    case TeamRole.MEMBER:
      return 'Member'
    default:
      return invitation.value.role
  }
})

const heading = computed(() => {
  if (status.value === 'pending') return 'Loading the invitation'
  if (error.value || !invitation.value) return 'Invitation not found'
  if (isExpired.value) return 'This invitation has expired'
  if (isAlreadyUsed.value) return 'This invitation was already used'
  return `Join ${invitation.value.team?.name}`
})

async function acceptInvitation() {
  accepting.value = true
  try {
    const result = await $fetch(`/api/invitations/${token}/accept`, {
      method: 'POST',
    })

    await useAuth().fetch()

    toast.success('Invitation accepted! Welcome to the team.')
    if (result.teamSlug) {
      await router.push(`/${result.teamSlug}`)
    } else {
      await router.push('/')
    }
  } catch (err: any) {
    toast.error(err.data?.message || 'Failed to accept invitation')
  } finally {
    accepting.value = false
  }
}

async function declineInvitation() {
  declining.value = true
  try {
    await $fetch(`/api/invitations/${token}/decline`, {
      method: 'POST',
    })
    toast.success('Invitation declined')
    await router.push('/login')
  } catch (err: any) {
    toast.error(err.data?.message || 'Failed to decline invitation')
  } finally {
    declining.value = false
  }
}

function loginWithRedirect(provider: string) {
  const redirect = `/invite/${token}`
  window.location.href = `/auth/${provider}?redirect=${encodeURIComponent(redirect)}`
}

async function logoutAndRedirect() {
  await useAuth().clear()
  const redirect = `/invite/${token}`
  await navigateTo(`/login?redirect=${encodeURIComponent(redirect)}`, { external: true })
}

useSeoMeta({
  title: invitation.value?.team?.name ? `Join ${invitation.value.team.name}` : 'Team Invitation',
  titleTemplate: '%s - Shelve'
})
</script>

<template>
  <AuthPage :title="heading">
    <template #description>
      <template v-if="status === 'pending'">
        One moment…
      </template>
      <template v-else-if="error || !invitation">
        The link is wrong, or someone removed the invitation.
      </template>
      <template v-else-if="isExpired">
        Ask a team admin to send you a new one.
      </template>
      <template v-else-if="isAlreadyUsed">
        It was already {{ invitation.status }}.
      </template>
      <template v-else-if="invitation.invitedBy">
        <span class="text-highlighted">{{ invitation.invitedBy.username }}</span> invited you as {{ roleLabel.toLowerCase() }}.
      </template>
      <template v-else>
        You're invited as {{ roleLabel.toLowerCase() }}.
      </template>
    </template>

    <div class="flex flex-col gap-4 p-6 sm:p-8">
      <USkeleton v-if="status === 'pending'" class="h-9 w-full" />
      <UButton
        v-else-if="error || isExpired"
        to="/login"
        block
        variant="outline"
        size="lg"
        label="Go to login"
      />
      <UButton
        v-else-if="isAlreadyUsed"
        to="/"
        block
        variant="outline"
        size="lg"
        label="Go to dashboard"
      />
      <template v-else-if="invitation">
        <p v-if="emailMismatch" class="text-sm text-muted text-center">
          <UIcon name="lucide:info" class="size-4 inline-block mr-1 align-text-bottom" />
          This invitation was sent to <span class="text-highlighted">{{ invitation.email }}</span>.
          You're logged in as <span class="text-highlighted">{{ user?.email }}</span>.
        </p>

        <div v-if="loggedIn && !emailMismatch" class="flex flex-col gap-3 w-full">
          <UButton
            block
            size="lg"
            :loading="accepting"
            :disabled="declining"
            label="Accept invitation"
            @click="acceptInvitation"
          />
          <UButton
            block
            size="lg"
            variant="outline"
            color="neutral"
            :loading="declining"
            :disabled="accepting"
            label="Decline"
            @click="declineInvitation"
          />
        </div>

        <div v-else-if="loggedIn && emailMismatch" class="flex flex-col gap-3 w-full">
          <p class="text-sm text-muted text-center">
            Please log in with the correct email address to accept this invitation.
          </p>
          <UButton
            block
            variant="outline"
            size="lg"
            label="Log out and switch account"
            @click="logoutAndRedirect"
          />
        </div>

        <div v-else class="flex flex-col gap-3 w-full">
          <p class="text-sm text-muted text-center mb-2">
            Sign in or create an account to accept this invitation
          </p>

          <UButton
            v-if="isGithubEnabled"
            block
            size="lg"
            icon="simple-icons:github"
            label="Continue with GitHub"
            @click="loginWithRedirect('github')"
          />
          <UButton
            v-if="isGoogleEnabled"
            block
            size="lg"
            icon="simple-icons:google"
            label="Continue with Google"
            @click="loginWithRedirect('google')"
          />

          <div v-if="isEmailEnabled && (isGithubEnabled || isGoogleEnabled)" class="flex items-center gap-3 my-2">
            <div class="flex-1 h-px bg-(--ui-border)" />
            <span class="text-xs text-muted">or</span>
            <div class="flex-1 h-px bg-(--ui-border)" />
          </div>

          <UButton
            v-if="isEmailEnabled"
            block
            variant="outline"
            size="lg"
            icon="lucide:mail"
            label="Continue with Email"
            :to="`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`"
          />
        </div>
      </template>
    </div>
  </AuthPage>
</template>
