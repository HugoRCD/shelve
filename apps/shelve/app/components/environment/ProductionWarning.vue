<script setup lang="ts">
import { TeamRole } from '@types'

const props = defineProps<{ teamSlug: string }>()

const route = useRoute()
// The page the button leads to, where each environment has its own edit button.
const onEnvironments = computed(() => route.path === `/${props.teamSlug}/environments`)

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
    orientation="horizontal"
    :title="unmarked.length === 1 ? `Is ${unmarked[0]} a production environment?` : 'Is one of these a production environment?'"
    :actions="[
      { label: unmarked.length === 1 ? 'It\'s not production' : 'None is production', size: 'sm', color: 'neutral', variant: 'ghost', loading: confirming, onClick: confirm },
      ...(onEnvironments ? [] : [{ label: 'Mark production', size: 'sm' as const, color: 'neutral' as const, variant: 'outline' as const, to: `/${teamSlug}/environments` }]),
    ]"
    :ui="{
      root: 'panel w-auto items-center border-t-0 rounded-none ring-0 shadow-none py-2 pr-(--app-gutter) pl-(--app-gutter) max-md:flex-wrap',
      wrapper: 'lg:flex-row lg:items-baseline lg:gap-2 max-md:basis-[calc(100%-2.5rem)]',
      title: 'shrink-0',
      description: 'mt-0',
      icon: 'size-4 max-lg:self-start max-lg:mt-0.5',
      actions: 'max-md:pl-6',
    }"
  >
    <template #description>
      Personal secrets can replace values in <span class="break-words text-default">{{ unmarked.join(', ') }}</span> until you mark it.
    </template>
  </UAlert>
</template>
