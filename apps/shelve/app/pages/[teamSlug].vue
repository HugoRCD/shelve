<script setup lang="ts">
import type { Team } from '@types'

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

const { user } = useAuth()
const roleIn = (team: Team) => team.members.find(({ userId }) => userId === user.value?.id)?.role
async function review() {
  const known = teams.value.find(({ slug }) => slug === teamSlug.value)
  if (known) await fetchUnreviewed(known)
  // The role may have changed since the teams were loaded.
  const current = await request
  if (!known || roleIn(known) !== roleIn(current)) await fetchUnreviewed(current)
}

await Promise.all([
  request,
  fetchEnvironments(),
  // The projects page tries again, and shows the error.
  projects.value ? undefined : fetchProjects().catch(() => {}),
  review(),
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
