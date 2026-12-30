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
    accessorKey: 'createdAt',
    header: 'Created',
  },
  {
    accessorKey: 'updatedAt',
    header: 'Updated',
  },
  {
    accessorKey: 'actions',
    header: '',
  }
]

const {
  loading,
  environments,
  fetchEnvironments,
  fetchUnreviewed,
} = useEnvironmentsService()
const envService = useEnvironmentsService()
const { updateLoading } = envService

const { projects, fetchProjects } = useProjectsService()
const team = useTeam()
const refresh = () => Promise.all([fetchEnvironments(), fetchUnreviewed(team.value)])

async function create() {
  await envService.createEnvironment(newEnv.value, newIsProduction.value)
  newEnv.value = ''
  newIsProduction.value = false
  open.value = false
  await refresh()
}

async function updateEnv(env: Environment, close: () => void) {
  await envService.updateEnvironment(env)
  close()
  // A rename also changes the projects' protected environments. Saving a project with the old ones would undo it.
  const refreshProjects = fetchProjects().catch(() => {
    projects.value = undefined!
  })
  await Promise.all([refresh(), refreshProjects])
}

async function deleteEnv(env: Environment) {
  await envService.deleteEnvironment(env)
  await refresh()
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
  if (!newEnv.value) {
    toast.error('Environment name is required')
    return
  }
  if (environments.value?.some(({ name }) => name === newEnv.value)) {
    toast.error('Environment name already exists')
    return
  }
  toast.promise(create(), {
    loading: 'Creating environment...',
    success: 'Environment created successfully',
    error: 'Error creating environment',
  })
}

function updateEnvironment(env: Environment, close: () => void) {
  toast.promise(updateEnv(env, close), {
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
    description="Every project in this team uses these."
  >
    <template v-if="canUpdate" #actions>
      <UPopover v-model:open="open" :content="{ align: 'end' }">
        <UButton variant="subtle" color="neutral" label="Create environment" icon="lucide:plus" size="sm" />
        <template #content>
          <form class="flex w-80 flex-col gap-4 p-4" @submit.prevent="createEnvironment">
            <UFormField label="Name">
              <UInput v-model="newEnv" placeholder="staging" required autofocus class="w-full" />
            </UFormField>
            <UCheckbox v-model="newIsProduction" label="This is production" :description="productionHint" />
            <UButton label="Create" size="sm" type="submit" class="self-end" />
          </form>
        </template>
      </UPopover>
    </template>

    <UTable :data="environments" :columns :loading>
      <template #name-cell="{ row }">
        <span class="flex items-center gap-2">
          {{ capitalize(row.original.name) }}
          <UTooltip v-if="row.original.isProduction" text="Marked as production">
            <UIcon name="lucide:shield-check" class="size-3.5 text-muted" aria-label="Marked as production" />
          </UTooltip>
        </span>
      </template>
      <template #createdAt-cell="{ row }">
        <RelativeTime :date="row.original.createdAt" label="Created" />
      </template>
      <template #updatedAt-cell="{ row }">
        <RelativeTime :date="row.original.updatedAt" label="Updated" />
      </template>
      <template #actions-cell="{ row }">
        <div class="flex justify-end gap-1">
          <UPopover v-if="canUpdate" :content="{ align: 'end' }" @update:open="value => { if (value) draft = { ...row.original } }">
            <UButton variant="ghost" size="sm" icon="lucide:pencil" :aria-label="`Edit ${row.original.name}`" />
            <template #content="{ close }">
              <form v-if="draft" class="flex w-80 flex-col gap-4 p-4" @submit.prevent="updateEnvironment(draft, close)">
                <UFormField label="Name">
                  <UInput v-model="draft.name" required class="w-full" />
                </UFormField>
                <UCheckbox v-model="draft.isProduction" label="This is production" :description="productionHint" />
                <UButton label="Save" :loading="updateLoading" size="sm" type="submit" class="self-end" />
              </form>
            </template>
          </UPopover>
          <UButton
            v-if="canDelete"
            variant="ghost"
            size="sm"
            icon="lucide:trash-2"
            class="text-muted hover:text-error"
            :aria-label="`Delete ${row.original.name}`"
            @click="openDeleteModal(row.original)"
          />
        </div>
      </template>
    </UTable>
  </PageSection>
</template>
