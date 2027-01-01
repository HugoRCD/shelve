<script setup lang="ts">
definePageMeta({
  layout: 'auth',
  middleware: [
    'auth', 'onboarding', async () => {
      const teams = useTeams()
      // A single team opens by itself, so check it is still there.
      if (teams.value.length < 2) await useTeamsService().fetchTeams()
      const [team] = teams.value
      // Nothing to choose.
      if (team && teams.value.length === 1) {
        useCookie('defaultTeamSlug').value = team.slug
        return navigateTo(`/${team.slug}`)
      }
    }
  ],
})

const { user } = useAuth()
const defaultTeamSlug = useCookie<string>('defaultTeamSlug')
const { teams, fetchTeams } = useTeamsService()

// This page stays up while the team loads.
const { currentRoute } = useRouter()
const opening = computed(() => currentRoute.value.params.teamSlug)

const fetchError = ref(false)
async function refresh() {
  fetchError.value = !await fetchTeams()
}
onMounted(refresh)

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

    <div v-if="teams.length" class="divide-y divide-default">
      <NuxtLink
        v-for="team in teams"
        :key="team.id"
        :to="`/${team.slug}`"
        class="group flex items-center gap-3 px-5 py-4 outline-inverted/40 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2"
        :class="{ 'pointer-events-none': opening, 'bg-muted': opening === team.slug }"
        @click="defaultTeamSlug = team.slug"
      >
        <UAvatar :src="team.logo" :alt="team.name" size="lg" class="rounded-md ring ring-default" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium text-highlighted">{{ team.name }}</span>
          <span class="block truncate text-sm text-muted">{{ team.slug }}</span>
        </span>
        <UIcon v-if="opening === team.slug" name="lucide:loader-circle" class="size-4 shrink-0 animate-spin text-muted" />
        <UIcon v-else name="lucide:chevron-right" class="size-4 shrink-0 text-dimmed group-hover:text-highlighted" />
      </NuxtLink>
    </div>
    <div v-else class="flex flex-col items-center gap-4 p-8 text-center">
      <p class="text-sm text-muted">
        {{ fetchError ? 'Your teams could not be loaded.' : 'You don\'t have a team yet.' }}
      </p>
      <UButton v-if="fetchError" variant="outline" label="Retry" @click="refresh" />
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
