<script setup lang="ts">
definePageMeta({
  layout: 'app',
  middleware: ['auth', 'onboarding', 'default-team']
})

const route = useRoute()
const team = useTeam()
const teamSlug = computed(() => route.params.teamSlug as string)
const defaultTeamSlug = useCookie<string>('defaultTeamSlug')
defaultTeamSlug.value = teamSlug.value

const { teams, fetchTeam } = useTeamsService()
const { fetchEnvironments, fetchUnreviewed } = useEnvironmentsService()
const { projects, fetchProjects } = useProjectsService()

// Everything the team's pages start with, at once: they open after one round trip, and nothing moves once they show.
const request = fetchTeam(teamSlug.value)
await Promise.all([
  request,
  fetchEnvironments(),
  // The projects page tries again, and shows the error.
  projects.value ? undefined : fetchProjects().catch(() => {}),
  (async () => fetchUnreviewed(teams.value.find(({ slug }) => slug === teamSlug.value) ?? await request))(),
])

useSeoMeta({
  titleTemplate: () => `%s - ${team.value?.name} - Shelve`
})
</script>

<template>
  <div class="flex flex-col">
    <EnvironmentProductionWarning :team-slug />
    <NuxtPage />
  </div>
</template>
