<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { TeamApiKey } from '@types'
import { TeamRole } from '@types'
import { ConfirmModal } from '#components'

const route = useRoute()
const teamSlug = route.params.teamSlug as string

const currentTeam = useTeam()
const { user } = useAuth()
// The team role itself: `useTeamRole()` treats platform admins as owners, but revoking takes a team owner.
const canRevoke = computed(() => currentTeam.value?.members.find(member => member.userId === user.value?.id)?.role === TeamRole.OWNER)

const columns = computed<TableColumn<TeamApiKey>[]>(() => [
  { accessorKey: 'user', header: 'Member' },
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'start', header: 'Prefix' },
  { accessorKey: 'scopes', header: 'Scopes' },
  { accessorKey: 'lastRequest', header: 'Last used' },
  { accessorKey: 'expiresAt', header: 'Expires' },
  ...canRevoke.value ? [{ accessorKey: 'actions', header: '' }] : [],
])

const apiKeys = ref<TeamApiKey[]>([])
const search = ref('')
const loading = ref(false)

const filteredApiKeys = computed(() => {
  const query = search.value.toLowerCase()
  return apiKeys.value.filter(apiKey => apiKey.name.toLowerCase().includes(query) || apiKey.user.username.toLowerCase().includes(query))
})

let latestFetch = 0

async function fetchApiKeys() {
  const fetchId = ++latestFetch
  loading.value = true
  try {
    const keys = await $fetch<TeamApiKey[]>(`/api/teams/${teamSlug}/api-keys`)
    // Each revoke refreshes after it commits, so only the newest refresh is sure to leave out every revoked key.
    if (fetchId === latestFetch) apiKeys.value = keys
  } catch {
    toast.error('Failed to fetch API keys')
  }
  if (fetchId === latestFetch) loading.value = false
}

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

function revoke(apiKey: TeamApiKey) {
  modal.open({
    title: `Revoke ${apiKey.name}?`,
    description: `${apiKey.user.username}'s API key stops working on this team right away. If it also reaches other teams they're in, it keeps working there.`,
    danger: true,
    onSuccess() {
      toast.promise(
        $fetch(`/api/teams/${teamSlug}/api-keys/${apiKey.id}`, { method: 'DELETE' }).then(() => {
          // Drops the row even when the refresh fails, so nobody revokes the key twice.
          apiKeys.value = apiKeys.value.filter(key => key.id !== apiKey.id)
          return fetchApiKeys()
        }),
        {
          loading: 'Revoking API key...',
          success: 'API key revoked',
          error: 'Failed to revoke API key',
        }
      )
    },
  })
}

fetchApiKeys()

useSeoMeta({ title: 'API keys' })
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p class="text-sm text-muted">
        Every unexpired API key a member holds that reaches this team. Scopes only show this team's projects and environments.
      </p>
      <UInput v-model="search" size="sm" placeholder="Search API keys" icon="lucide:search" />
    </div>

    <UTable
      :columns
      :data="filteredApiKeys"
      :loading
      :ui="{
        base: 'table-fixed border-separate border-spacing-0',
        thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
        tbody: '[&>tr]:last:[&>td]:border-b-0',
        th: 'first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r',
        td: 'border-b border-default'
      }"
    >
      <template #user-cell="{ row }">
        <span class="flex items-center gap-2">
          <UAvatar :src="row.original.user.avatar" :alt="row.original.user.username" size="xs" img-class="object-cover" />
          <span class="truncate">{{ row.original.user.username }}</span>
        </span>
      </template>
      <template #start-cell="{ row }">
        <ApiKeyToggle :start="row.original.start" />
      </template>
      <template #scopes-cell="{ row }">
        <ApiKeyScopes :api-key="row.original" />
      </template>
      <template #lastRequest-cell="{ row }">
        <DatePopover v-if="row.original.lastRequest" :date="row.original.lastRequest" label="Last used" />
        <span v-else class="text-sm text-muted">never</span>
      </template>
      <template #expiresAt-cell="{ row }">
        <DatePopover v-if="row.original.expiresAt" :date="row.original.expiresAt" label="Expires" />
        <span v-else class="text-sm text-muted">never</span>
      </template>
      <template #actions-cell="{ row }">
        <UButton
          size="sm"
          color="error"
          variant="ghost"
          icon="lucide:ban"
          label="Revoke"
          @click="revoke(row.original)"
        />
      </template>
    </UTable>
  </div>
</template>
