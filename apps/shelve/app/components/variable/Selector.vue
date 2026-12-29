<script setup lang="ts">
import type { Variable } from '@types'
import { ConfirmModal } from '#components'

const props = defineProps<{
  variables: Variable[]
}>()

const route = useRoute()
const projectId = route.params.projectId as string
const selectedVariables = useSelectedVariables(projectId)
const groups = useVariableGroups(projectId)

const { deleteVariables, bulkAssignGroup } = useVariablesService()

const loading = ref(false)

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

const teamEnv = useEnvironments()

function selectAllVisible() {
  selectedVariables.value = [...props.variables]
}

async function deleteSelectedVariables() {
  loading.value = true
  const ids = selectedVariables.value.map((v: Variable) => v.id)
  await deleteVariables(ids)
  selectedVariables.value = []
  loading.value = false
}

function openDeleteModal() {
  modal.open({
    title: 'Are you sure?',
    description: `You are about to delete ${selectedVariables.value.length} variable${selectedVariables.value.length > 1 ? 's' : '' }, this action cannot be undone`,
    danger: true,
    onSuccess() {
      toast.promise(deleteSelectedVariables(), {
        loading: 'Deleting variables...',
        success: 'Variables have been deleted',
        error: 'Failed to delete variables',
      })
    },
  })
}

async function assignGroupToSelected(groupId: number | null) {
  const ids = selectedVariables.value.map((v: Variable) => v.id)
  await bulkAssignGroup(ids, groupId)
  selectedVariables.value = []
}

const groupMenuItems = computed(() => [
  [
    {
      label: 'None',
      icon: 'lucide:x',
      onSelect: () => assignGroupToSelected(null),
    },
    ...groups.value.map((g) => ({
      label: g.name,
      icon: 'lucide:folder',
      onSelect: () => assignGroupToSelected(g.id),
    })),
  ],
])
</script>

<template>
  <div class="flex flex-wrap items-center gap-1 panel bg-muted py-2 pr-3 pl-(--app-gutter)">
    <span class="mr-2 text-sm text-highlighted tabular-nums">{{ selectedVariables.length }} selected</span>
    <UButton size="sm" variant="ghost" icon="lucide:text-select" label="Select all" @click="selectAllVisible" />
    <UButton size="sm" variant="ghost" icon="lucide:x" label="Clear" @click="selectedVariables = []" />
    <div class="ml-auto flex items-center gap-1">
      <VariableGithubSync :selected-variables />
      <UDropdownMenu
        :items="teamEnv.map(env => ({ label: `For ${capitalize(env.name)}`, icon: 'lucide:copy', onSelect: () => copyEnv(selectedVariables, env.id) }))"
        :content="{ align: 'end' }"
      >
        <UButton size="sm" icon="lucide:copy" variant="ghost" label="Copy" />
      </UDropdownMenu>
      <UDropdownMenu v-if="groups.length" :items="groupMenuItems" :content="{ align: 'end' }">
        <UButton size="sm" variant="ghost" icon="lucide:folder-plus" label="Group" />
      </UDropdownMenu>
      <UButton
        size="sm"
        variant="ghost"
        class="text-error"
        icon="lucide:trash-2"
        label="Delete"
        :loading
        @click="openDeleteModal"
      />
    </div>
  </div>
</template>
