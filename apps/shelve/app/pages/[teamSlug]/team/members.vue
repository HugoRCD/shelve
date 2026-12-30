<script setup lang="ts">
import { h, resolveComponent } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import type { TableColumn } from '@nuxt/ui'
import type { Member, TeamInvitation } from '@types'
import { TeamRole } from '@types'
import { ConfirmModal } from '#components'

const { updateMember, removeMember, fetchPendingInvitations, cancelInvitation } = useTeamsService()

const currentTeam = useTeam()
const teamRole = useTeamRole()

const pendingInvitations = useState<TeamInvitation[]>(`invitations-${currentTeam.value.slug}`, () => [])
const loadingInvitations = ref(false)
const cancellingInvitation = ref<number | null>(null)

async function loadPendingInvitations() {
  if (!hasAccess(teamRole.value, TeamRole.ADMIN)) return
  loadingInvitations.value = true
  try {
    pendingInvitations.value = await fetchPendingInvitations()
  } catch (error) {
    console.error('Failed to fetch pending invitations', error)
  } finally {
    loadingInvitations.value = false
  }
}

async function handleCancelInvitation(invitation: TeamInvitation) {
  cancellingInvitation.value = invitation.id
  try {
    await cancelInvitation(invitation.id)
    pendingInvitations.value = pendingInvitations.value.filter(i => i.id !== invitation.id)
    toast.success('Invitation cancelled')
  } catch (error: any) {
    toast.error(error.data?.message || 'Failed to cancel invitation')
  } finally {
    cancellingInvitation.value = null
  }
}

function handleInvitationSent() {
  loadPendingInvitations()
}

onMounted(() => {
  loadPendingInvitations()
})

// Members logic
const members = computed(() => currentTeam.value?.members.filter((member) => member.user.username.toLowerCase().includes(search.value.toLowerCase())))
const canDelete = computed(() => hasAccess(teamRole.value, TeamRole.OWNER))
const canUpdate = computed(() => hasAccess(teamRole.value, TeamRole.ADMIN))

const search = ref('')
const table = useTemplateRef('table')
const updateLoading = ref(false)

// eslint-disable-next-line @typescript-eslint/naming-convention
const UButton = resolveComponent('UButton')

function changeMemberRole(memberId: number, role: TeamRole) {
  updateLoading.value = true
  toast.promise(updateMember(memberId, role), {
    loading: 'Updating member role...',
    success: 'Member role updated successfully',
    error: 'Error updating member role',
  })
  updateLoading.value = false
}

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

const columns: TableColumn<Member>[] = [
  {
    accessorKey: 'username',
    header: 'Member',
  },
  {
    accessorKey: 'email',
    header: 'Email',
  },
  {
    accessorKey: 'role',
    header: 'Role',
  },
  {
    accessorKey: 'createdAt',
    header: ({ column }) => {
      const isSorted = column.getIsSorted()

      return h(UButton, {
        color: 'neutral',
        variant: 'ghost',
        size: 'xs',
        label: 'Joined',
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

const items = (row: Member) => [
  [
    {
      label: 'Set as Owner',
      icon: 'lucide:crown',
      disabled: row.role === TeamRole.OWNER || !hasAccess(teamRole.value, TeamRole.OWNER),
      onSelect: () => {
        if (row.role === TeamRole.OWNER) {
          toast.success('User is already an owner')
          return
        }
        changeMemberRole(row.id, TeamRole.OWNER)
      },
    },
    {
      label: 'Set as Admin',
      icon: 'lucide:shield',
      disabled: row.role === TeamRole.ADMIN || !hasAccess(teamRole.value, TeamRole.ADMIN),
      onSelect: () => {
        if (row.role === TeamRole.ADMIN) {
          toast.success('User is already an admin')
          return
        }
        changeMemberRole(row.id, TeamRole.ADMIN)
      },
    },
    {
      label: 'Set as Member',
      icon: 'lucide:user',
      disabled: row.role === TeamRole.MEMBER || !hasAccess(teamRole.value, TeamRole.ADMIN),
      onSelect: () => {
        changeMemberRole(row.id, TeamRole.MEMBER)
      },
    },
  ],
  [
    {
      label: 'Delete',
      icon: 'lucide:trash-2',
      color: 'error' as const,
      disabled: !canDelete.value,
      onSelect: () => {
        if (row.role === TeamRole.OWNER) {
          toast.error('Cannot delete team owner')
          return
        }
        modal.open({
          title: 'Are you sure?',
          description: `You are about to remove ${row.user.username} from the team.`,
          danger: true,
          onSuccess() {
            toast.promise(removeMember(row.id), {
              loading: 'Removing member...',
              success: 'Member removed successfully',
              error: 'Error removing member',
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

useSeoMeta({
  title: 'Members',
})

definePageMeta({
  title: 'Members',
})
</script>

<template>
  <div class="flex flex-col">
    <Teleport defer to="#page-actions">
      <UInput
        v-model="search"
        size="sm"
        placeholder="Search members"
        aria-label="Search members"
        icon="lucide:search"
        class="w-48"
      />
      <TeamAddMember v-if="members && canUpdate" :members @invitation-sent="handleInvitationSent" />
    </Teleport>

    <UTable
      ref="table"
      v-model:pagination="pagination"
      v-model:sorting="sorting"
      :data="members"
      :columns
      :loading="updateLoading"
      :pagination-options="{
        getPaginationRowModel: getPaginationRowModel()
      }"
    >
      <template #username-cell="{ row }">
        <span class="flex items-center gap-2.5">
          <UAvatar :src="row.original.user.avatar" :alt="row.original.user.username" size="xs" />
          <span class="truncate">{{ row.original.user.username }}</span>
        </span>
      </template>
      <template #email-cell="{ row }">
        <button type="button" class="max-w-full cursor-pointer truncate text-muted transition-colors hover:text-highlighted" @click="copyToClipboard(row.original.user.email)">
          {{ row.original.user.email }}
        </button>
      </template>
      <template #role-cell="{ row }">
        <UBadge :label="capitalize(row.original.role)" variant="subtle" />
      </template>
      <template #createdAt-cell="{ row }">
        <RelativeTime :date="row.original.createdAt" label="Joined" />
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end">
          <UDropdownMenu v-if="canUpdate && row.original.role !== TeamRole.OWNER" :items="items(row.original)" :content="{ align: 'end' }">
            <UButton variant="ghost" size="sm" icon="lucide:ellipsis" :aria-label="`Actions for ${row.original.user.username}`" />
          </UDropdownMenu>
        </div>
      </template>
    </UTable>

    <div v-if="(table?.tableApi?.getFilteredRowModel().rows.length || 0) > pagination.pageSize" class="flex justify-center pt-4">
      <UPagination
        :default-page="(table?.tableApi?.getState().pagination.pageIndex || 0) + 1"
        :items-per-page="table?.tableApi?.getState().pagination.pageSize"
        :total="table?.tableApi?.getFilteredRowModel().rows.length"
        @update:page="(p) => table?.tableApi?.setPageIndex(p - 1)"
      />
    </div>

    <div v-if="canUpdate && pendingInvitations.length > 0" class="mt-8 space-y-3">
      <div class="flex items-center gap-2">
        <h3 class="text-sm font-medium text-highlighted">
          Pending invitations
        </h3>
        <span class="text-sm text-muted tabular-nums">{{ pendingInvitations.length }}</span>
      </div>
      <div class="divide-y divide-default panel">
        <div
          v-for="invitation in pendingInvitations"
          :key="invitation.id"
          class="flex items-center justify-between gap-4 px-(--app-gutter) py-3"
        >
          <div class="flex items-center gap-3">
            <UIcon name="lucide:mail" class="size-4 shrink-0 text-muted" />
            <div>
              <p class="text-sm font-medium text-highlighted">
                {{ invitation.email }}
              </p>
              <p class="text-xs text-muted">
                Invited as {{ invitation.role }}<template v-if="invitation.invitedBy">
                  by {{ invitation.invitedBy.username }}
                </template>
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs text-muted">
              Expires {{ new Date(invitation.expiresAt).toLocaleDateString() }}
            </span>
            <UButton
              size="xs"
              variant="ghost"
              icon="lucide:x"
              :aria-label="`Cancel the invitation for ${invitation.email}`"
              :loading="cancellingInvitation === invitation.id"
              @click="handleCancelInvitation(invitation)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
