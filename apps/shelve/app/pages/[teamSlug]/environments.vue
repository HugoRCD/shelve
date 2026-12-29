<script setup lang="ts">
import { type Environment, TeamRole } from '@types'
import { ConfirmModal } from '#components'

const teamRole = useTeamRole()

const canDelete = computed(() => hasAccess(teamRole.value, TeamRole.OWNER))
const canUpdate = computed(() => hasAccess(teamRole.value, TeamRole.ADMIN))

const newEnv = ref('')
const newIsProduction = ref(false)
// A copy, so the table keeps showing what is saved until the update goes through.
const draft = ref<Environment>()
const productionHint = 'Personal secrets never apply here.'
const open = ref(false)

const columns = [
  {
    accessorKey: 'name',
    header: 'Name',
  },
  {
    accessorKey: 'isProduction',
    header: 'Production',
  },
  {
    accessorKey: 'createdAt',
    header: 'Created At',
  },
  {
    accessorKey: 'updatedAt',
    header: 'Updated At',
  },
  {
    accessorKey: 'actions',
    header: 'Actions',
  }
]

const {
  loading,
  updateLoading,
  environments,
  fetchEnvironments,
} = useEnvironmentsService()
const envService = useEnvironmentsService()

async function create() {
  await new Promise(resolve => setTimeout(resolve, 2000))

  await envService.createEnvironment(newEnv.value, newIsProduction.value)
  await fetchEnvironments()
  newEnv.value = ''
  newIsProduction.value = false
}

async function updateEnv(env: Environment) {
  await envService.updateEnvironment(env)
  await fetchEnvironments()
}

async function deleteEnv(env: Environment) {
  await envService.deleteEnvironment(env)
  await fetchEnvironments()
}

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

function openDeleteModal(env: Environment) {
  if (environments.value.length === 1) {
    toast.error('You cannot delete the last environment')
    return
  }
  modal.open({
    title: 'Are you sure?',
    description: `You are about to delete ${env.name}. This action cannot be undone and all variables associated with this environment will be lost.`,
    danger: true,
    onSuccess() {
      toast.promise(deleteEnv(env), {
        loading: 'Deleting environment...',
        success: 'Environment deleted successfully',
        error: 'Error deleting environment',
      })
    },
  })
}

function createEnvironment() {
  toast.promise(create(), {
    loading: 'Creating environment...',
    success: 'Environment created successfully',
    error: 'Error creating environment',
  })
}

function updateEnvironment(env: Environment) {
  toast.promise(updateEnv(env), {
    loading: 'Updating environment...',
    success: 'Environment updated successfully',
    error: 'Error updating environment',
  })
}

useSeoMeta({
  title: 'Environments',
})
</script>

<template>
  <PageSection
    title="Environments"
    description="Create, update, and delete environments"
  >
    <UTable
      :data="environments"
      :columns
      :loading
      :ui="{
        base: 'table-fixed border-separate border-spacing-0',
        thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
        tbody: '[&>tr]:last:[&>td]:border-b-0',
        th: 'first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r',
        td: 'border-b border-default'
      }"
    >
      <template #name-cell="{ row }">
        {{ capitalize(row.original.name) }}
      </template>
      <template #isProduction-cell="{ row }">
        <span :class="{ 'text-muted': !row.original.isProduction }">{{ row.original.isProduction ? 'Yes' : 'No' }}</span>
      </template>
      <template #createdAt-cell="{ row }">
        <DatePopover :date="row.original.createdAt" label="Created At" />
      </template>
      <template #updatedAt-cell="{ row }">
        <DatePopover :date="row.original.updatedAt" label="Updated At" />
      </template>
      <template #actions-cell="{ row }">
        <div class="flex gap-2">
          <UPopover v-if="canUpdate" arrow @update:open="value => { if (value) draft = { ...row.original } }">
            <UButton variant="soft" icon="heroicons:pencil" />
            <template #content>
              <UCard v-if="draft">
                <form class="flex flex-col gap-4" @submit.prevent="updateEnvironment(draft)">
                  <UFormField label="Environment name">
                    <div class="flex items-center gap-2">
                      <UInput v-model="draft.name" placeholder="New environment name" required />
                      <UButton label="Update" :loading="updateLoading" size="sm" type="submit" />
                    </div>
                  </UFormField>
                  <UCheckbox v-model="draft.isProduction" label="This is production" :description="productionHint" />
                </form>
              </UCard>
            </template>
          </UPopover>
          <UButton
            v-if="canDelete"
            color="error"
            variant="soft"
            icon="heroicons:trash"
            @click="openDeleteModal(row.original)"
          />
        </div>
      </template>
    </UTable>

    <template #actions>
      <form v-if="canUpdate" class="flex items-center gap-2" @submit.prevent="createEnvironment">
        <UPopover v-if="canUpdate" v-model:open="open" arrow>
          <CustomButton label="Create environment" size="sm" />
          <template #content>
            <UCard>
              <form class="flex flex-col gap-4" @submit.prevent="createEnvironment">
                <div class="flex items-center gap-2">
                  <UInput v-model="newEnv" placeholder="New environment name" required />
                  <UButton label="Create" loading-auto size="sm" type="submit" />
                </div>
                <UCheckbox v-model="newIsProduction" label="This is production" :description="productionHint" />
              </form>
            </UCard>
          </template>
        </UPopover>
      </form>
    </template>
  </PageSection>
</template>
