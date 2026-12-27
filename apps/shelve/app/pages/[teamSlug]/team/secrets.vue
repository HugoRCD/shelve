<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { Environment, Project, TeamSecret } from '@types'
import { TeamRole } from '@types'
import { ConfirmModal, SecretTeamForm } from '#components'

const route = useRoute()
const teamSlug = route.params.teamSlug as string

const { user } = useAuth()
const currentTeam = useTeam()
const role = computed(() => currentTeam.value?.members.find(({ userId }) => userId === user.value?.id)?.role)

const columns: TableColumn<TeamSecret>[] = [
  { accessorKey: 'key', header: 'Name' },
  { accessorKey: 'projectIds', header: 'Projects' },
  { accessorKey: 'environmentIds', header: 'Environments' },
  { accessorKey: 'updatedAt', header: 'Changed' },
  { accessorKey: 'actions', header: '' },
]

const { data: secrets, status, refresh } = useFetch<TeamSecret[]>(`/api/teams/${teamSlug}/secrets`, { default: () => [] })
const { data: projects } = useFetch<Project[]>(`/api/teams/${teamSlug}/projects`, { default: () => [] })
const { data: environments } = useFetch<Environment[]>(`/api/teams/${teamSlug}/environments`, { default: () => [] })

const names = (list: { id: number; name: string }[], ids: number[]) => list.filter(({ id }) => ids.includes(id)).map(({ name }) => name)

const overlay = useOverlay()
const form = overlay.create(SecretTeamForm)
const confirm = overlay.create(ConfirmModal)

function edit(secret?: TeamSecret) {
  form.open({ teamSlug, projects: projects.value, environments: environments.value, secret, onSaved: () => refresh() })
}

function remove(secret: TeamSecret) {
  confirm.open({
    title: `Delete ${secret.key}?`,
    description: 'Every project that uses it loses the value. This cannot be undone.',
    danger: true,
    onSuccess() {
      toast.promise($fetch(`/api/teams/${teamSlug}/secrets/${secret.id}`, { method: 'DELETE' }).then(() => refresh()), {
        loading: 'Deleting secret...',
        success: 'Secret deleted',
        error: 'Failed to delete the secret',
      })
    },
  })
}

useSeoMeta({ title: 'Secrets' })
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p class="text-sm text-muted">
        <code>shelve run</code> adds these to every project you pick. Change a value once, and all of them get it.
      </p>
      <CustomButton size="sm" label="Share a secret" @click="edit()" />
    </div>

    <UTable
      :columns
      :data="secrets"
      :loading="status === 'pending'"
      empty="No shared secrets yet."
      :ui="{
        base: 'table-fixed border-separate border-spacing-0 w-full min-w-2xl',
        thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
        tbody: '[&>tr]:last:[&>td]:border-b-0',
        th: 'first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r',
        td: 'border-b border-default'
      }"
    >
      <template #key-cell="{ row }">
        <p class="truncate font-mono text-xs text-highlighted" :title="row.original.key">
          {{ row.original.key }}
        </p>
      </template>
      <template #projectIds-cell="{ row }">
        <p v-if="row.original.projectIds.length" class="truncate" :title="names(projects, row.original.projectIds).join(', ')">
          {{ names(projects, row.original.projectIds).join(', ') }}
        </p>
        <span v-else class="text-sm text-muted">none yet</span>
      </template>
      <template #environmentIds-cell="{ row }">
        <div class="flex flex-wrap gap-1">
          <UBadge v-for="name in names(environments, row.original.environmentIds)" :key="name" size="sm" color="neutral" variant="subtle">
            {{ name }}
          </UBadge>
        </div>
      </template>
      <template #updatedAt-cell="{ row }">
        <DatePopover :date="row.original.updatedAt" label="Changed" />
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end gap-1">
          <UButton
            v-if="hasAccess(role, TeamRole.ADMIN)"
            size="sm"
            color="neutral"
            variant="ghost"
            label="Edit"
            :aria-label="`Edit ${row.original.key}`"
            @click="edit(row.original)"
          />
          <UButton
            v-if="hasAccess(role, TeamRole.OWNER)"
            size="sm"
            color="error"
            variant="ghost"
            icon="lucide:trash-2"
            :aria-label="`Delete ${row.original.key}`"
            @click="remove(row.original)"
          />
        </div>
      </template>
    </UTable>
  </div>
</template>
