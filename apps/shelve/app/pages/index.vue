<script setup lang="ts">
import type { Team } from '@types'

definePageMeta({
  layout: 'auth',
  middleware: ['auth', 'onboarding'],
})

const teams = useTeams()
const navLoading = ref(false)
const { user } = useAuth()
const defaultTeamSlug = useCookie<string>('defaultTeamSlug')

const router = useRouter()

const {
  loading,
  fetchTeams,
  selectTeam,
} = useTeamsService()

const fetchError = ref(false)

onMounted(async () => {
  try {
    await fetchTeams()
    if (teams.value && teams.value.length === 1) {
      const [team] = teams.value
      if (team) {
        defaultTeamSlug.value = team.slug
        await router.push(`/${team.slug}`)
      }
    }
  } catch (error) {
    console.error('Failed to fetch teams:', error)
    fetchError.value = true
  }
})

const active = ref()

async function navigateToTeam(team: Team) {
  active.value = team.id
  navLoading.value = true
  await new Promise((resolve) => setTimeout(resolve, 100))
  defaultTeamSlug.value = team.slug
  await selectTeam(team)
}

useSeoMeta({
  title: () => `Home - ${user.value?.username}`,
  titleTemplate: '%s - Shelve'
})
</script>

<template>
  <AuthPage title="Choose a team">
    <template #description>
      Signed in as {{ user?.username }}
    </template>

    <div v-if="loading" class="divide-y divide-default">
      <div v-for="i in 2" :key="i" class="flex items-center gap-3 px-5 py-4">
        <USkeleton class="size-9 rounded-md" />
        <div class="flex flex-col gap-2">
          <USkeleton class="h-3 w-40" />
          <USkeleton class="h-3 w-16" />
        </div>
      </div>
    </div>
    <div v-else-if="teams?.length" class="divide-y divide-default">
      <button
        v-for="team in teams"
        :key="team.id"
        type="button"
        class="group flex w-full cursor-pointer items-center gap-3 px-5 py-4 text-left outline-inverted/40 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2"
        @click="navigateToTeam(team)"
      >
        <UAvatar :src="team.logo" :alt="team.name" size="lg" class="rounded-md ring ring-default" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium text-highlighted">{{ team.name }}</span>
          <span class="block truncate text-sm text-muted">{{ team.slug }}</span>
        </span>
        <UIcon
          :name="navLoading && active === team.id ? 'lucide:loader-circle' : 'lucide:arrow-right'"
          class="size-4 shrink-0 text-muted transition group-hover:text-highlighted"
          :class="{ 'animate-spin': navLoading && active === team.id }"
        />
      </button>
    </div>
    <div v-else class="flex flex-col items-center gap-4 p-8 text-center">
      <p class="text-sm text-muted">
        {{ fetchError ? 'Your teams could not be loaded.' : 'You don\'t have a team yet.' }}
      </p>
      <UButton v-if="fetchError" variant="outline" label="Retry" @click="fetchTeams()" />
      <UButton v-else to="/onboarding" label="Create your first team" />
    </div>

    <template #footer>
      <UButton
        variant="ghost"
        size="sm"
        class="mt-6 text-muted"
        icon="lucide:log-out"
        label="Log out"
        @click="useLogout"
      />
    </template>
  </AuthPage>
</template>
