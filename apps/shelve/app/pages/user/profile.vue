<script setup lang="ts">
import { ConfirmModal } from '#components'

const { user, clear } = useAuth()

const updateLoading = ref(false)

async function updateCurrentUser() {
  updateLoading.value = true
  try {
    await $fetch('/api/user', {
      method: 'PUT',
      body: {
        username: user.value!.username,
        avatar: user.value!.avatar,
      },
    })
    toast.success('Profile updated successfully')
  } catch (e) {
    toast.error('An error occurred')
  }
  updateLoading.value = false
}

const signOutOthersLoading = ref(false)

async function signOutOtherDevices() {
  signOutOthersLoading.value = true
  try {
    await $fetch('/api/auth/revoke-other-sessions', { method: 'POST' })
    toast.success('Signed out of every other device')
  } catch (e) {
    toast.error('An error occurred')
  }
  signOutOthersLoading.value = false
}

async function deleteUser() {
  await $fetch('/api/user', {
    method: 'DELETE',
  })
  await clear()
  await navigateTo('/login', { external: true })
}

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

function deleteAccount() {
  modal.open({
    title: 'Delete my account',
    description: `You are about to delete ${user.value!.username}. This action cannot be undone and all data associated with this account will be lost.`,
    danger: true,
    onSuccess() {
      toast.promise(deleteUser(), {
        loading: 'Deleting account...',
        success: 'Account deleted successfully',
        error: 'Error deleting account',
      })
    },
  })
}

useSeoMeta({
  title: () => `Profile - ${user.value?.username}`,
})

definePageMeta({
  title: 'Profile',
})
</script>

<template>
  <PageSection v-if="user" title="Account" description="Who you are, and where you're signed in.">
    <template #tabs>
      <NavigationTabs where="user" />
    </template>

    <form @submit.prevent="updateCurrentUser">
      <SettingsCard title="Personal information" description="Your teammates see your username and avatar.">
        <UFormField label="Username">
          <UInput v-model="user.username" class="w-full" />
        </UFormField>
        <UFormField label="Email">
          <UInput v-model="user.email" disabled class="w-full" />
        </UFormField>
        <UFormField label="Avatar" help="The address of an image.">
          <div class="flex items-center gap-2">
            <UAvatar :src="user.avatar" :alt="user.username" class="ring ring-default" />
            <UInput v-model="user.avatar" class="w-full" />
          </div>
        </UFormField>
        <template #footer>
          <UButton type="submit" size="sm" :loading="updateLoading" label="Save" />
        </template>
      </SettingsCard>
    </form>

    <SettingsCard
      title="Sessions"
      description="Sign out of every other browser and device. This one stays signed in, and API keys, including the CLI's, keep working."
    >
      <UButton
        label="Sign out of other devices"
        variant="outline"
        size="sm"
        icon="lucide:log-out"
        :loading="signOutOthersLoading"
        class="self-start md:self-end"
        @click="signOutOtherDevices"
      />
    </SettingsCard>

    <SettingsCard title="Delete account" description="Removes your account for good. This can't be undone.">
      <UButton
        color="error"
        variant="subtle"
        size="sm"
        icon="lucide:trash-2"
        label="Delete account"
        class="self-start md:self-end"
        @click="deleteAccount"
      />
    </SettingsCard>
  </PageSection>
</template>
