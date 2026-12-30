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
    icon: 'lucide:users',
    value: 'members'
  },
  {
    label: 'Secrets',
    icon: 'lucide:lock-keyhole',
    value: 'secrets'
  },
  {
    label: 'API keys',
    icon: 'lucide:key-round',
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
    icon: 'lucide:scroll-text',
    value: 'audit-logs',
    adminOnly: true
  },
  {
    label: 'Settings',
    icon: 'lucide:settings',
    value: 'settings'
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
      return 'Every unexpired API key that reaches this team. Scopes only show what belongs to it.'
    case 'secrets':
      return 'Change a value once, and every project you picked gets it.'
    case 'agents':
      return 'Let Amp, Cursor, Devin, GitHub Actions and Vercel read secrets without an API key. Each sign-in lasts an hour.'
    case 'audit-logs':
      return 'Every sensitive action in this team.'
    case 'settings':
      return 'Its name, address and logo.'
    default:
      return 'Who can open this team\'s projects, and what they can change.'
  }
})

// A tab's code is ready before the first click.
onMounted(() => items.value.forEach(({ value }) => preloadRouteComponents(`/${teamSlug}/team/${value}`)))

useSeoMeta({
  titleTemplate: () => `%s - ${currentTeam.value.name} Team - Shelve`
})
</script>

<template>
  <PageSection
    title="Team"
    :description="sectionDescription"
  >
    <template #tabs>
      <UTabs
        v-model="activeTab"
        :items
        :content="false"
        variant="link"
        class="-mx-(--app-gutter) -mb-px"
        :ui="{ list: 'border-b-0 overflow-x-auto no-scrollbar px-(--app-gutter) scroll-px-(--app-gutter)', trigger: 'shrink-0', indicator: 'bottom-0' }"
      />
    </template>
    <NuxtPage />
  </PageSection>
</template> 
