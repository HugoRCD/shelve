<script setup lang="ts">
import { TeamRole } from '@types'

const props = defineProps<{ teamSlug: string }>()

const { user } = useAuth()
const team = useTeam()
// The team role itself: `useTeamRole()` treats platform admins as owners, but the route doesn't.
const isAdmin = computed(() => hasAccess(team.value?.members.find(({ userId }) => userId === user.value?.id)?.role, TeamRole.ADMIN))

const unmarked = ref<string[]>([])
const confirming = ref(false)

// Again whenever the environments are fetched, so marking one updates the list.
watch([() => props.teamSlug, isAdmin, useEnvironments()], async ([slug, admin]) => {
  if (!admin) {
    unmarked.value = []
    return
  }
  const names = await $fetch<string[]>(`/api/teams/${slug}/production-review`).catch(() => [])
  if (slug === props.teamSlug) unmarked.value = names
}, { immediate: true })

async function confirm() {
  confirming.value = true
  try {
    await $fetch(`/api/teams/${props.teamSlug}/production-review`, { method: 'POST' })
    unmarked.value = []
  } catch {
    toast.error('Failed to save your answer')
  }
  confirming.value = false
}
</script>

<template>
  <UAlert
    v-if="unmarked.length"
    color="warning"
    variant="subtle"
    icon="lucide:triangle-alert"
    :title="unmarked.length === 1 ? `Is ${unmarked[0]} a production environment?` : 'Is one of these a production environment?'"
    :actions="[
      { label: 'Mark production', color: 'neutral', to: `/${teamSlug}/environments` },
      { label: unmarked.length === 1 ? 'It\'s not production' : 'None is production', color: 'neutral', variant: 'outline', loading: confirming, onClick: confirm },
    ]"
  >
    <template #description>
      Someone in the team now has personal secrets. They replace the project's values for that person in
      <span class="font-medium break-words">{{ unmarked.join(', ') }}</span>, unless you mark it as production.
    </template>
  </UAlert>
</template>
