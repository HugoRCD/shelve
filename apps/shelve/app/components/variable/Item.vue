<script setup lang="ts">
import { type Environment, TeamRole, type Variable } from '@types'

const { variable, environments, isSelected } = defineProps<{
  variable: Variable
  environments: Environment[]
  isSelected: boolean
}>()

const route = useRoute()
const projectId = route.params.projectId as string

const teamRole = useTeamRole()
const canDelete = computed(() => hasAccess(teamRole.value, TeamRole.OWNER))
const canUpdate = computed(() => hasAccess(teamRole.value, TeamRole.ADMIN))

const {
  updateLoading,
  deleteLoading,
  updateVariable,
  deleteVariable,
  bulkAssignGroup,
} = useVariablesService()

const groups = useVariableGroups(projectId)
const selectedVariables = useSelectedVariables(projectId)

const targetIds = computed(() => {
  if (isSelected && selectedVariables.value.length > 1) {
    return selectedVariables.value.map(v => v.id)
  }
  return [variable.id]
})

const emit = defineEmits(['toggleSelected'])
// A copy, so typing doesn't change the saved variable.
const localVariable = ref({ ...variable })
const localDescription = ref(variable.description || '')
const localGroupId = ref(variable.groupId || undefined)

const environmentsValues = ref<Record<string, string>>(
  Object.fromEntries(environments.map((env) => [env.id, variable.values.find((v) => v.environmentId === env.id)?.value ?? ''])),
)

function resetDraft() {
  localVariable.value = { ...variable }
  localDescription.value = variable.description || ''
  localGroupId.value = variable.groupId || undefined
  environmentsValues.value = Object.fromEntries(environments.map((env) => [env.id, variable.values.find((v) => v.environmentId === env.id)?.value ?? '']))
}

watch(() => variable, resetDraft)

const groupItems = computed(() =>
  [{ label: 'None', value: undefined }, ...groups.value.map((g) => ({ label: g.name, value: g.id }))]
)

const variableToUpdate = computed(() => ({
  ...localVariable.value,
  description: localDescription.value || null,
  groupId: localGroupId.value || null,
  values: environments.map((env) => ({
    environmentId: env.id,
    value: environmentsValues.value[env.id] ?? '',
  }))
}))

// What's saved, not what the open form holds.
const saved = computed(() => Object.fromEntries(variable.values.map(({ environmentId, value }) => [environmentId, value])))

const copiedId = ref<number>()
function copyFor(env: Environment) {
  copyToClipboard(`${variable.key}=${saved.value[env.id]}`, 'Variable copied to clipboard')
  copiedId.value = env.id
  setTimeout(() => {
    copiedId.value = undefined
  }, 1500)
}

const showEdit = ref(false)

const form = useTemplateRef<HTMLFormElement>('form')
async function addFor(env: Environment) {
  showEdit.value = true
  await nextTick()
  form.value?.querySelector<HTMLInputElement>(`#value-${variable.id}-${env.id}`)?.focus()
}

async function save() {
  if (await updateVariable(variableToUpdate.value)) showEdit.value = false
}

const handleClick = (event: MouseEvent) => {
  emit('toggleSelected', event)
}

const assignGroupLabel = computed(() => {
  const count = targetIds.value.length
  return count > 1 ? `Assign ${count} variables to group` : 'Assign to group'
})

const assignGroupChildren = computed(() => [
  ...(variable.groupId
    ? [
      {
        label: 'None',
        icon: 'lucide:x',
        onSelect: () => bulkAssignGroup(targetIds.value, null),
      },
    ]
    : []),
  ...groups.value.map((g) => ({
    label: g.name,
    icon: variable.groupId === g.id ? 'lucide:check' : 'lucide:folder',
    onSelect: () => bulkAssignGroup(targetIds.value, variable.groupId === g.id ? null : g.id),
  })),
])

const items = computed(() => [
  [
    {
      label: 'Edit',
      icon: 'lucide:edit',
      onSelect: () => {
        showEdit.value = !showEdit.value
      },
    },
    ...(groups.value.length
      ? [
        {
          label: assignGroupLabel.value,
          icon: 'lucide:folder-plus',
          children: assignGroupChildren.value,
        },
      ]
      : []),
    ...environments.map((env) => ({
      label: `Copy ${env.name} variable`,
      icon: 'lucide:copy',
      onSelect: () => {
        copyToClipboard(`${localVariable.value.key}=${environmentsValues.value[env.id]}`, 'Variable copied to clipboard')
      },
    })),
  ],
  [
    {
      label: 'Delete',
      icon: 'lucide:trash-2',
      color: 'error',
      onSelect: () => {
        deleteVariable(variable.id)
      },
    },
  ]
])
</script>

<template>
  <UContextMenu :items>
    <div>
      <div
        class="flex w-full items-stretch transition-colors select-none md:grid md:grid-cols-(--columns)"
        :class="[showEdit ? 'bg-muted' : 'cursor-pointer', isSelected && !showEdit ? 'bg-elevated' : 'hover:bg-muted']"
        @click="showEdit ? null : handleClick($event)"
      >
        <div class="flex min-w-0 flex-1 items-center gap-4 py-3 pl-(--app-gutter)">
          <UCheckbox :model-value="isSelected" :disabled="showEdit" :aria-label="`Select ${variable.key}`" />
          <div class="min-w-0 flex-1 pr-3">
            <p class="truncate font-mono text-sm text-highlighted" :title="variable.key">
              {{ variable.key }}
            </p>
            <p v-if="variable.description" class="truncate text-xs text-dimmed">
              {{ variable.description }}
            </p>
            <div class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 md:hidden">
              <span v-for="env in environments" :key="env.id" class="flex items-center gap-1.5 text-xs" :class="saved[env.id] ? 'text-muted' : 'text-dimmed'">
                <span class="size-1.5 rounded-full" :class="saved[env.id] ? 'bg-success' : 'ring ring-inset ring-(--ui-text-dimmed)'" />
                {{ capitalize(env.name) }}
              </span>
            </div>
          </div>
        </div>
        <button
          v-for="env in environments"
          :key="env.id"
          type="button"
          class="group/cell relative flex min-w-0 cursor-pointer items-center border-l px-3 border-default text-muted outline-inverted/40 transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2 max-md:hidden"
          :class="saved[env.id] ? 'hover:bg-elevated' : 'hatch'"
          :aria-label="saved[env.id] ? `Copy ${variable.key} for ${env.name}` : `${variable.key} has no value in ${env.name}. Add one`"
          :title="saved[env.id] ? `Copy for ${env.name}` : `No value in ${env.name}. Add one`"
          @click.stop="saved[env.id] ? copyFor(env) : addFor(env)"
        >
          <template v-if="saved[env.id]">
            <span class="font-mono text-xs tracking-widest group-hover/cell:opacity-0 group-focus-visible/cell:opacity-0">••••••</span>
            <UIcon :name="copiedId === env.id ? 'lucide:check' : 'lucide:copy'" class="absolute left-3 size-3.5 opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100" />
          </template>
          <UIcon v-else name="lucide:plus" class="size-3.5 opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100" />
        </button>
        <div class="flex items-center border-l border-default px-3 max-md:hidden">
          <RelativeTime :date="variable.updatedAt" label="Last updated" class="text-xs! text-muted!" />
        </div>
        <div class="flex shrink-0 items-center justify-end pr-3">
          <UButton
            variant="ghost"
            icon="lucide:chevron-right"
            size="sm"
            class="text-dimmed"
            :aria-label="`Edit ${variable.key}`"
            :aria-expanded="showEdit"
            :ui="{ leadingIcon: showEdit ? 'rotate-90 transition-transform duration-200' : 'transition-transform duration-200' }"
            @click.stop="showEdit = !showEdit"
          />
        </div>
      </div>
      <form v-if="showEdit" ref="form" class="flex flex-col gap-5 border-t border-default bg-muted px-(--app-gutter) py-5" @submit.prevent="save">
        <div class="grid gap-4 md:grid-cols-3">
          <UFormField label="Name">
            <VariableInput v-model="localVariable.key" type="key" class="w-full" />
          </UFormField>
          <UFormField label="Description">
            <UInput v-model="localDescription" placeholder="Optional" class="w-full" />
          </UFormField>
          <UFormField label="Group">
            <USelectMenu v-model="localGroupId" :items="groupItems" value-key="value" class="w-full" placeholder="No group" />
          </UFormField>
        </div>
        <fieldset class="flex flex-col gap-2">
          <legend class="mb-2 text-sm font-medium text-default">
            Values
          </legend>
          <div v-for="env in environments" :key="env.id" class="flex items-center gap-3">
            <UTooltip :text="`Copy ${localVariable.key} for ${env.name}`">
              <button
                type="button"
                class="w-28 shrink-0 cursor-pointer truncate text-left text-sm text-muted transition-colors hover:text-highlighted"
                @click="copyToClipboard(`${localVariable.key}=${environmentsValues[env.id]}`, 'Variable copied to clipboard')"
              >
                {{ capitalize(env.name) }}
              </button>
            </UTooltip>
            <VariableInput :id="`value-${variable.id}-${env.id}`" v-model="environmentsValues[env.id]" type="value" class="min-w-0 flex-1" :aria-label="`Value in ${env.name}`" />
          </div>
        </fieldset>
        <div class="flex items-center justify-end gap-2">
          <UButton
            v-if="canDelete"
            size="sm"
            variant="ghost"
            class="mr-auto -ml-2.5 text-error"
            label="Delete"
            :loading="deleteLoading"
            @click="deleteVariable(variable.id)"
          />
          <UButton size="sm" variant="ghost" label="Cancel" @click="resetDraft(); showEdit = false" />
          <UButton v-if="canUpdate" size="sm" type="submit" label="Save" :loading="updateLoading" />
        </div>
      </form>
    </div>
  </UContextMenu>
</template>
