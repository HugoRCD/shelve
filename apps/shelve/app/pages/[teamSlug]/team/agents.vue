<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { TrustedAgent } from '@types'
import { ConfirmModal } from '#components'

const route = useRoute()
const teamSlug = route.params.teamSlug as string

const { fetchScopeLabels, environmentName } = useScopeLabels()

const columns: TableColumn<TrustedAgent>[] = [
  { accessorKey: 'identity', header: 'Agent' },
  { accessorKey: 'project', header: 'Project' },
  { accessorKey: 'environmentIds', header: 'Environments' },
  { accessorKey: 'createdBy', header: 'Trusted by' },
  { accessorKey: 'lastUsedAt', header: 'Last used' },
  { accessorKey: 'actions', header: '' },
]

const agents = useState<TrustedAgent[]>(`agents-${teamSlug}`, () => [])
const loading = ref(false)

let latestFetch = 0

async function fetchAgents() {
  const fetchId = ++latestFetch
  loading.value = true
  try {
    const [list] = await Promise.all([$fetch<TrustedAgent[]>(`/api/teams/${teamSlug}/agents`), fetchScopeLabels()])
    // Each change refreshes after it commits, so only the newest refresh is sure to show them all.
    if (fetchId === latestFetch) agents.value = list
  } catch {
    toast.error('Failed to fetch trusted agents')
  }
  if (fetchId === latestFetch) loading.value = false
}

const PLATFORMS: Record<string, string> = {
  amp: 'Amp',
  cursor: 'Cursor',
  devin: 'Devin',
  github: 'GitHub Actions',
  vercel: 'Vercel',
}
const platform = (identity: string) => PLATFORMS[identity.split(':')[0]!] ?? 'Unknown'

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

function remove(agent: TrustedAgent) {
  modal.open({
    title: `Stop trusting this ${platform(agent.identity)} agent?`,
    description: `It can no longer read the secrets of ${agent.project.name}, and the keys it holds stop working right away.`,
    danger: true,
    onSuccess() {
      toast.promise(
        $fetch(`/api/teams/${teamSlug}/agents/${agent.id}`, { method: 'DELETE' }).then(() => {
          // Drops the row even when the refresh fails, so nobody removes the agent twice.
          agents.value = agents.value.filter(({ id }) => id !== agent.id)
          return fetchAgents()
        }),
        {
          loading: 'Removing agent...',
          success: 'Agent removed',
          error: 'Failed to remove the agent',
        }
      )
    },
  })
}

fetchAgents()

useSeoMeta({ title: 'Agents' })
</script>

<template>
  <div class="flex flex-col">
    <Teleport defer to="#page-actions">
      <AgentTrust :team-slug @trust="fetchAgents" />
    </Teleport>

    <UTable
      :columns
      :data="agents"
      :loading
      :empty="loading ? ' ' : 'No trusted agents yet.'"
    >
      <template #identity-cell="{ row }">
        <p class="font-medium text-highlighted">
          {{ platform(row.original.identity) }}
        </p>
        <p class="truncate font-mono text-xs text-muted" :title="row.original.identity">
          {{ row.original.identity }}
        </p>
      </template>
      <template #project-cell="{ row }">
        <span class="truncate">{{ row.original.project.name }}</span>
      </template>
      <template #environmentIds-cell="{ row }">
        <div class="flex flex-wrap gap-1">
          <UBadge v-for="id in row.original.environmentIds" :key="id" size="sm" color="neutral" variant="subtle">
            {{ environmentName(id) }}
          </UBadge>
        </div>
      </template>
      <template #createdBy-cell="{ row }">
        <span class="flex items-center gap-2">
          <UAvatar :src="row.original.createdBy.avatar" :alt="row.original.createdBy.username" size="xs" img-class="object-cover" />
          <span class="truncate">{{ row.original.createdBy.username }}</span>
        </span>
      </template>
      <template #lastUsedAt-cell="{ row }">
        <RelativeTime v-if="row.original.lastUsedAt" :date="row.original.lastUsedAt" label="Last used" />
        <span v-else class="text-muted">Never</span>
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end">
          <UButton
            size="sm"
            variant="ghost"
            class="text-muted hover:text-error"
            icon="lucide:trash-2"
            label="Remove"
            @click="remove(row.original)"
          />
        </div>
      </template>
    </UTable>
  </div>
</template>
