<script setup lang="ts">
import { TeamRole } from '@types'

definePageMeta({
  middleware: (to, from) => {
    const teamSlug = to.params.teamSlug || from.params.teamSlug || ''
    if (to.path === `/${teamSlug}/team`) {
      return `/${teamSlug}/team/members`
    }
  }
})

const route = useRoute()
const router = useRouter()
const teamSlug = route.params.teamSlug as string

const currentTeam = useTeam()
const teamRole = useTeamRole()

// Only admins and owners can read the audit log, so members don't get its tab.
const items = computed(() => [
  {
    label: 'Members',
    icon: 'nucleo:users',
    value: 'members'
  },
  {
    label: 'Settings',
    icon: 'nucleo:gear-2',
    value: 'settings'
  },
  {
    label: 'Audit logs',
    icon: 'nucleo:list-checkbox',
    value: 'audit-logs'
  },
].filter(item => item.value !== 'audit-logs' || hasAccess(teamRole.value, TeamRole.ADMIN)))

const activeTab = computed({
  get() {
    return route.path.split('/').pop() || 'members'
  },
  set(tab) {
    router.push({
      path: `/${teamSlug}/team/${tab}`
    })
  }
})

const sectionDescription = computed(() => {
  switch (activeTab.value) {
    case 'audit-logs':
      return 'Review every sensitive action across this team.'
    case 'settings':
      return 'Manage team settings and preferences.'
    default:
      return 'Manage team members and settings'
  }
})

useSeoMeta({
  titleTemplate: () => `%s - ${currentTeam.value.name} Team - Shelve`
})
</script>

<template>
  <PageSection
    title="Team"
    :description="sectionDescription"
    :image="currentTeam?.logo"
  >
    <UTabs v-model="activeTab" :items variant="link" class="w-full mb-2" />
    <NuxtPage />
  </PageSection>
</template> 
