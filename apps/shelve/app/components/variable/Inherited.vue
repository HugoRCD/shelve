<script setup lang="ts">
import type { PersonalSecret, TeamSecret, Variable } from '@types'

/** What `shelve run` adds to the project's own variables, so nobody wonders where a value comes from. */
const props = defineProps<{ teamSlug: string; projectId: number; variables: Variable[] }>()

const { data: teamSecrets } = useFetch<TeamSecret[]>(() => `/api/teams/${props.teamSlug}/secrets`, { default: () => [] })
const { data: ownSecrets } = useFetch<PersonalSecret[]>('/api/user/secrets', { default: () => [] })

const sources = computed(() => [
  {
    label: 'Also from the team',
    to: `/${props.teamSlug}/team/secrets`,
    keys: teamSecrets.value.filter(({ projectIds }) => projectIds.includes(props.projectId)).map(({ key }) => key),
  },
  {
    label: 'Replaced for you',
    to: '/user/secrets',
    // The others would be noise here: they reach every project.
    keys: ownSecrets.value.filter(({ key }) => props.variables.some(variable => variable.key === key)).map(({ key }) => key),
  },
].filter(({ keys }) => keys.length))
</script>

<template>
  <dl v-if="sources.length" class="space-y-1 py-5 text-sm">
    <div v-for="{ label, to, keys } in sources" :key="to" class="flex items-baseline gap-3">
      <dt class="shrink-0 text-muted">
        <ULink :to class="underline-offset-4 hover:underline">
          {{ label }}
        </ULink>
      </dt>
      <dd class="min-w-0 truncate font-mono text-xs" :title="keys.join(', ')">
        {{ keys.join(', ') }}
      </dd>
    </div>
  </dl>
</template>
