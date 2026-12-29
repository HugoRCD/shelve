<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

definePageMeta({
  layout: 'auth',
  middleware: 'auth'
})

const schema = z.object({
  teamName: z.string({ error: 'Team name is required' })
    .min(3, 'Team name must be at least 3 characters long')
    .max(20, 'Team name must be at most 20 characters long')
})

type Schema = z.output<typeof schema>

const state = reactive<Partial<Schema>>({
  teamName: undefined,
})

const { user } = useAuth()
const defaultTeamSlug = useCookie<string>('defaultTeamSlug')

const {
  createTeam,
  selectTeam,
} = useTeamsService()

async function createTeamAndCompleteOnboarding(event: FormSubmitEvent<Schema>) {
  try {
    const team = await createTeam(event.data.teamName)
    if (!team) return
    await $fetch('/api/user/onboarding', {
      method: 'POST',
      body: {
        teamSlug: team.slug,
      }
    })

    user.value!.onboarding = true

    defaultTeamSlug.value = team.slug
    await selectTeam(team)
  } catch (error) {
    console.error(error)
    toast.error('Failed to complete onboarding')
  }
}
</script>

<template>
  <AuthPage title="Welcome to Shelve">
    <template #description>
      Projects and secrets belong to a team. Create yours to start.
    </template>

    <UForm :state :schema class="flex flex-col gap-4 p-6 sm:p-8" @submit="createTeamAndCompleteOnboarding">
      <UFormField name="teamName" label="Team name">
        <UInput v-model="state.teamName" size="lg" class="w-full" placeholder="Acme" autofocus />
      </UFormField>
      <UButton label="Create team" size="lg" block loading-auto type="submit" />
    </UForm>

    <template #footer>
      <UButton
        variant="ghost"
        size="sm"
        class="mt-6 text-muted"
        icon="lucide:log-out"
        label="Log out"
        @click="useLogout()"
      />
    </template>
  </AuthPage>
</template>
