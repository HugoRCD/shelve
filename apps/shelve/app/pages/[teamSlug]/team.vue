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
const { user } = useAuth()
// The team role itself: `useTeamRole()` treats platform admins as owners, but the audit log doesn't.
const memberRole = computed(() => currentTeam.value?.members.find(member => member.userId === user.value?.id)?.role)

// Only admins and owners can read the team's API keys, trusted agents and audit log, so members don't get their tabs.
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
    label: 'Secrets',
    icon: 'lucide:lock-keyhole',
    value: 'secrets'
  },
  {
    label: 'API keys',
    icon: 'nucleo:key',
    value: 'api-keys',
    adminOnly: true
  },
  {
    label: 'Agents',
    icon: 'lucide:bot',
    value: 'agents',
    adminOnly: true
  },
  {
    label: 'Audit logs',
    icon: 'nucleo:list-checkbox',
    value: 'audit-logs',
    adminOnly: true
  },
].filter(item => !item.adminOnly || hasAccess(memberRole.value, TeamRole.ADMIN)))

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
    case 'api-keys':
      return 'See the API keys that reach this team, and revoke them.'
    case 'secrets':
      return 'Share one value between several projects.'
    case 'agents':
      return 'Let cloud agents read secrets without an API key.'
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
