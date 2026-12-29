<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { PersonalSecret } from '@types'
import { ConfirmModal, SecretPersonalForm } from '#components'

const columns: TableColumn<PersonalSecret>[] = [
  { accessorKey: 'key', header: 'Name' },
  { accessorKey: 'inOwnAgents', header: 'Used in' },
  { accessorKey: 'updatedAt', header: 'Changed' },
  { accessorKey: 'actions', header: '' },
]

const { data: secrets, status, refresh } = useFetch<PersonalSecret[]>('/api/user/secrets', { default: () => [] })

const overlay = useOverlay()
const form = overlay.create(SecretPersonalForm)
const confirm = overlay.create(ConfirmModal)

function edit(secret?: PersonalSecret) {
  form.open({ secret, onSaved: () => refresh() })
}

function remove(secret: PersonalSecret) {
  confirm.open({
    title: `Delete ${secret.key}?`,
    description: 'Your projects go back to the value of the project or the team, when they have one. This cannot be undone.',
    danger: true,
    onSuccess() {
      toast.promise($fetch(`/api/user/secrets/${secret.id}`, { method: 'DELETE' }).then(() => refresh()), {
        loading: 'Deleting secret...',
        success: 'Secret deleted',
        error: 'Failed to delete the secret',
      })
    },
  })
}

useSeoMeta({ title: 'My secrets' })
</script>

<template>
  <PageSection title="My secrets" description="Only you use them, in every project outside production">
    <UTable
      :columns
      :data="secrets"
      :loading="status === 'pending'"
      empty="No secrets of your own yet."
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
      <template #inOwnAgents-cell="{ row }">
        {{ row.original.inOwnAgents ? 'My machine and my Amp threads' : 'My machine' }}
      </template>
      <template #updatedAt-cell="{ row }">
        <DatePopover :date="row.original.updatedAt" label="Changed" />
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end gap-1">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            label="Edit"
            :aria-label="`Edit ${row.original.key}`"
            @click="edit(row.original)"
          />
          <UButton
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

    <template #trailing>
      <CustomButton size="sm" label="Add a secret" @click="edit()" />
    </template>
  </PageSection>
</template>
