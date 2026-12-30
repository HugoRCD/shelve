<script setup lang="ts">
import { h, resolveComponent } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import type { TableColumn } from '@nuxt/ui'
import { AuthType, Role, type User } from '@types'
import { ConfirmModal } from '#components'

const { data: users, status, refresh } = useFetch<User[]>('/api/admin/users', {
  method: 'GET',
  watch: false,
})

async function deleteCache() {
  try {
    await $fetch('/api/admin/cache', {
      method: 'DELETE'
    })
    toast.success('Cache cleared')
  } catch (error) {
    toast.error('Failed to clear cache')
  }
}

const search = ref()
const table = useTemplateRef('table')
const updateLoading = ref(false)
const deleteLoading = ref(false)

// eslint-disable-next-line @typescript-eslint/naming-convention
const UButton = resolveComponent('UButton')


async function changeUserRole(id: number, role: string) {
  try {
    updateLoading.value = true
    await $fetch(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: {
        role,
      },
    })
    toast.success('User role updated')
    await refresh()
  } catch (error) {
    toast.error('Error updating user role')
  }
  updateLoading.value = false
}

async function deleteUser(id: number) {
  deleteLoading.value = true
  try {
    await $fetch(`/api/admin/users/${id}`, {
      method: 'DELETE',
    })
    await refresh()
  } catch (error) { /* empty */ }
  deleteLoading.value = false
}

const columns: TableColumn<User>[] = [
  {
    accessorKey: 'username',
    header: 'Username',
  },
  {
    accessorKey: 'email',
    header: 'Email',
    meta: { class: { th: 'w-1/5' } },
  },
  {
    accessorKey: 'role',
    header: 'Role',
  },
  {
    accessorKey: 'authType',
    header: 'Auth',
  },
  {
    accessorKey: 'onboarding',
    header: 'Onboarding',
  },
  {
    accessorKey: 'cliInstalled',
    header: 'CLI',
  },
  {
    accessorKey: 'createdAt',
    header: ({ column }) => {
      const isSorted = column.getIsSorted()

      return h(UButton, {
        color: 'neutral',
        variant: 'ghost',
        size: 'xs',
        label: 'Created',
        icon: isSorted
          ? isSorted === 'asc'
            ? 'i-lucide-arrow-up-narrow-wide'
            : 'i-lucide-arrow-down-wide-narrow'
          : 'i-lucide-arrow-up-down',
        class: '-mx-2 font-normal text-muted',
        onClick: () => column.toggleSorting(column.getIsSorted() === 'asc')
      })
    },
  },
  {
    accessorKey: 'updatedAt',
    header: ({ column }) => {
      const isSorted = column.getIsSorted()

      return h(UButton, {
        color: 'neutral',
        variant: 'ghost',
        size: 'xs',
        label: 'Updated',
        icon: isSorted
          ? isSorted === 'asc'
            ? 'i-lucide-arrow-up-narrow-wide'
            : 'i-lucide-arrow-down-wide-narrow'
          : 'i-lucide-arrow-up-down',
        class: '-mx-2 font-normal text-muted',
        onClick: () => column.toggleSorting(column.getIsSorted() === 'asc')
      })
    },
  },
  {
    accessorKey: 'actions',
    header: '',
  },
]

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

const items = (row: User) => [
  [
    {
      label: 'Set as Admin',
      icon: 'lucide:shield-check',
      onSelect: () => {
        if (row.role === Role.ADMIN) {
          toast.success('User is already an admin')
          return
        }
        changeUserRole(row.id, Role.ADMIN)
      },
    },
    {
      label: 'Set as User',
      icon: 'lucide:circle-user',
      onSelect: () => {
        changeUserRole(row.id, Role.USER)
      },
    },
  ],
  [
    {
      label: 'Delete',
      icon: 'lucide:trash-2',
      color: 'error',
      onSelect: () => {
        if (row.role === Role.ADMIN) {
          toast.error('Cannot delete admin')
          return
        }
        modal.open({
          title: 'Are you sure?',
          description: `You are about to delete ${row.username ? row.username : row.email}, this action cannot be undone.`,
          danger: true,
          onSuccess() {
            toast.promise(deleteUser(row.id), {
              loading: 'Deleting user...',
              success: 'User has been deleted',
              error: 'Failed to delete user',
            })
          },
        })
      },
    },
  ],
]

const pagination = ref({
  pageIndex: 0,
  pageSize: 20
})

const sorting = ref([
  {
    id: 'createdAt',
    desc: true,
  }
])

watch(search, () => {
  pagination.value.pageIndex = 0
})

useSeoMeta({
  title: 'Admin',
})
</script>

<template>
  <PageSection
    title="Administration"
    description="Across every team."
  >
    <template #tabs>
      <NavigationTabs where="admin" />
    </template>

    <template #actions>
      <UInput v-model="search" size="sm" placeholder="Search users" aria-label="Search users" icon="lucide:search" />
      <UButton
        label="Clear cache"
        variant="outline"
        size="sm"
        icon="lucide:trash-2"
        loading-auto
        @click="deleteCache"
      />
    </template>
    <AdminStats />
    <UTable
      ref="table"
      v-model:pagination="pagination"
      v-model:global-filter="search"
      v-model:sorting="sorting"
      :data="users"
      :columns
      :loading="status === 'pending' || updateLoading || deleteLoading"
      :pagination-options="{
        getPaginationRowModel: getPaginationRowModel()
      }"
    >
      <template #username-cell="{ row }">
        <span class="flex items-center gap-2.5">
          <UAvatar :src="row.original.avatar" :alt="row.original.username" size="xs" />
          <ULink v-if="row.original.authType === AuthType.GITHUB" :to="`https://github.com/${row.original.username}`" target="_blank" class="truncate text-highlighted hover:underline">
            {{ row.original.username }}
          </ULink>
          <span v-else class="truncate">{{ row.original.username }}</span>
        </span>
      </template>
      <template #email-cell="{ row }">
        <p class="truncate" :title="row.original.email">
          {{ row.original.email }}
        </p>
      </template>
      <template #role-cell="{ row }">
        <UBadge :label="capitalize(row.original.role)" variant="subtle" />
      </template>
      <template #authType-cell="{ row }">
        <div class="flex items-center">
          <UIcon
            v-if="row.original.authType === AuthType.GITHUB"
            name="i-simple-icons-github"
            class="size-4"
          />
          <UIcon
            v-else-if="row.original.authType === AuthType.GOOGLE"
            name="i-simple-icons-google"
            class="size-4"
          />
          <UIcon
            v-else-if="row.original.authType === AuthType.EMAIL"
            name="i-lucide-mail"
            class="size-4"
          />
        </div>
      </template>
      <template #onboarding-cell="{ row }">
        <template v-if="row.original.onboarding">
          <UIcon name="lucide:check" class="block size-4 text-success" aria-hidden="true" />
          <span class="sr-only">Yes</span>
        </template>
        <span v-else class="text-dimmed">No</span>
      </template>
      <template #cliInstalled-cell="{ row }">
        <template v-if="row.original.cliInstalled">
          <UIcon name="lucide:check" class="block size-4 text-success" aria-hidden="true" />
          <span class="sr-only">Yes</span>
        </template>
        <span v-else class="text-dimmed">No</span>
      </template>
      <template #createdAt-cell="{ row }">
        <RelativeTime :date="row.original.createdAt" label="Created" />
      </template>
      <template #updatedAt-cell="{ row }">
        <RelativeTime :date="row.original.updatedAt" label="Updated" />
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end">
          <UDropdownMenu :items="items(row.original)">
            <UButton variant="ghost" size="sm" icon="lucide:ellipsis" :aria-label="`Actions for ${row.original.username}`" />
          </UDropdownMenu>
        </div>
      </template>
    </UTable>
    <div class="flex justify-center pt-4">
      <UPagination
        v-if="(table?.tableApi?.getFilteredRowModel().rows.length || 0) > pagination.pageSize"
        :default-page="(table?.tableApi?.getState().pagination.pageIndex || 0) + 1"
        :items-per-page="table?.tableApi?.getState().pagination.pageSize"
        :total="table?.tableApi?.getFilteredRowModel().rows.length"
        @update:page="(p) => table?.tableApi?.setPageIndex(p - 1)"
      />
    </div>
  </PageSection>
</template>
