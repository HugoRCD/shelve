<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { type ApiKey } from '@types'
import { ConfirmModal } from '#components'

const columns: TableColumn<ApiKey>[] = [
  {
    accessorKey: 'name',
    header: 'Name',
  },
  {
    accessorKey: 'start',
    header: 'Prefix',
  },
  {
    accessorKey: 'scopes',
    header: 'Scopes',
  },
  {
    accessorKey: 'createdAt',
    header: 'Created',
  },
  {
    accessorKey: 'lastRequest',
    header: 'Last used',
  },
  {
    accessorKey: 'expiresAt',
    header: 'Expires',
  },
  {
    accessorKey: 'actions',
    header: '',
  },
]

const items = (row: ApiKey) => [
  [
    {
      label: 'Delete',
      icon: 'lucide:trash-2',
      color: 'error' as const,
      onSelect: () => {
        modal.open({
          title: 'Are you sure?',
          description: `You are about to delete ${row.name} API key which is currently ${isApiKeyActive(row.lastRequest) ? 'active' : 'inactive'}, this action cannot be undone.`,
          danger: true,
          onSuccess() {
            toast.promise(deleteApiKey(row), {
              loading: 'Deleting API key...',
              success: 'API key has been deleted',
              error: 'Failed to delete API key',
            })
          },
        })
      },
    },
  ],
]

const apiKeys = useState<ApiKey[]>('user-api-keys', () => [])
const search = ref('')
const loading = ref(false)

const filteredApiKeys = computed(() => {
  if (!search.value) return apiKeys.value
  return apiKeys.value!.filter((apiKey: ApiKey) => apiKey.name.toLowerCase().includes(search.value.toLowerCase()))
})

async function fetchApiKeys() {
  loading.value = true
  try {
    apiKeys.value = await $fetch<ApiKey[]>('/api/api-keys', {
      method: 'GET',
    })
  } catch (error) {
    toast.error('Failed to fetch API keys')
  }
  loading.value = false
}

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

async function deleteApiKey(apiKey: ApiKey) {
  await $fetch(`/api/api-keys/${apiKey.id}`, {
    method: 'DELETE',
  })
  await fetchApiKeys()
}

function isApiKeyActive(value: string | Date | null) {
  if (!value) return false
  const lastRequest = new Date(value)
  const oneWeekAgo = new Date(Date.now() - 1000 * 60 * 60 * 24 * 7)
  return lastRequest > oneWeekAgo
}

fetchApiKeys()

useSeoMeta({
  title: 'API keys',
})
</script>

<template>
  <PageSection
    title="Account"
    description="Keys for the CLI and CI."
  >
    <template #tabs>
      <NavigationTabs where="user" />
    </template>

    <UTable
      :columns
      :data="filteredApiKeys"
      :loading
      :empty="loading ? ' ' : 'No API keys.'"
    >
      <template #start-cell="{ row }">
        <ApiKeyToggle :start="row.original.start" />
      </template>
      <template #scopes-cell="{ row }">
        <ApiKeyScopes :api-key="row.original" />
      </template>
      <template #createdAt-cell="{ row }">
        <RelativeTime :date="row.original.createdAt" label="Created" />
      </template>
      <template #lastRequest-cell="{ row }">
        <UTooltip :text="isApiKeyActive(row.original.lastRequest) ? 'Used in the last 7 days' : 'Not used in the last 7 days'">
          <span class="inline-flex items-center gap-2">
            <span class="size-1.5 shrink-0 rounded-full" :class="isApiKeyActive(row.original.lastRequest) ? 'bg-success' : 'bg-accented'" />
            <RelativeTime v-if="row.original.lastRequest" :date="row.original.lastRequest" label="Last used" />
            <span v-else class="text-muted">Never</span>
          </span>
        </UTooltip>
      </template>
      <template #expiresAt-cell="{ row }">
        <RelativeTime v-if="row.original.expiresAt" :date="row.original.expiresAt" label="Expires" />
        <span v-else class="text-muted">Never</span>
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end">
          <UDropdownMenu :items="items(row.original)" :content="{ align: 'end' }">
            <UButton variant="ghost" size="sm" icon="lucide:ellipsis" :aria-label="`Actions for ${row.original.name}`" />
          </UDropdownMenu>
        </div>
      </template>
    </UTable>

    <template #actions>
      <UInput
        v-model="search"
        size="sm"
        placeholder="Search API keys"
        aria-label="Search API keys"
        icon="lucide:search"
        class="w-48"
      />
      <ApiKeyCreate @create="fetchApiKeys" />
    </template>
  </PageSection>
</template>
