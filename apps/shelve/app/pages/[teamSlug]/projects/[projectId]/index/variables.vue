<script setup lang="ts">
import type { Variable, VariableGroup } from '@types'

definePageMeta({
  title: 'Project',
})

const route = useRoute()
const projectId = route.params.projectId as string
const variables = useVariables(projectId)
const groups = useVariableGroups(projectId)

const { loading, fetchVariables } = useVariablesService()
const { fetchGroups } = useVariableGroupsService()

if (!variables.value) fetchVariables()
if (!groups.value.length) fetchGroups()

const project = useProject(projectId)
const teamEnv = useEnvironments()
const selectedVariables = useSelectedVariables(projectId)
const lastSelectedIndex = ref<number | null>(null)
const searchTerm = ref('')
const selectedEnvironment = ref([])
const order = ref('desc')
const collapseGroups = useCookie<boolean>('collapseGroups')
const openGroups = ref<Record<number, boolean>>({})

const environments = useEnvironments()

const creating = ref(false)
const isFiltered = computed(() => !!searchTerm.value || !!selectedEnvironment.value.length)

// The environments can load after the page.
const items = computed(() => environments.value?.map((env) => ({ label: capitalize(env.name), value: env.id })) || [])

const filteredVariables = computed(() => {
  let filtered = variables.value || []

  if (searchTerm.value) {
    filtered = filtered.filter(variable =>
      variable.key.toLowerCase().includes(searchTerm.value.toLowerCase())
    )
  }

  if (selectedEnvironment.value.length) {
    filtered = filtered.filter(variable => {
      return variable.values.some(value => {
        return selectedEnvironment.value.some((env: { value: string }) => {
          return +env.value === value.environmentId && value.value !== ''
        })
      })
    })
  }

  filtered = filtered.sort((a, b) => {
    if (order.value === 'asc') {
      return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  })

  return filtered
})

type GroupedVariables = {
  group: VariableGroup | null
  variables: Variable[]
}

const groupedVariables = computed<GroupedVariables[]>(() => {
  const vars = filteredVariables.value
  const result: GroupedVariables[] = []
  const groupMap = new Map<number, Variable[]>()
  const ungrouped: Variable[] = []

  for (const v of vars) {
    if (v.groupId && v.group) {
      const list = groupMap.get(v.groupId)
      if (list) list.push(v)
      else groupMap.set(v.groupId, [v])
    } else {
      ungrouped.push(v)
    }
  }

  const sortedGroups = [...groups.value].sort((a, b) => a.position - b.position)
  for (const group of sortedGroups) {
    const groupVars = groupMap.get(group.id)
    if (groupVars?.length) {
      result.push({ group, variables: groupVars })
    }
  }

  if (ungrouped.length) {
    result.push({ group: null, variables: ungrouped })
  }

  return result
})

// How many variables have a value in each environment.
const coverage = computed(() => (environments.value ?? []).map(env => ({
  env,
  set: (variables.value ?? []).filter(({ values }) => values.some(({ environmentId, value }) => environmentId === env.id && value)).length,
})))

const allCollapsed = computed(() => {
  const groupIds = groups.value.map(g => g.id)
  return groupIds.length > 0 && groupIds.every(id => !isGroupOpen(id))
})

function isGroupOpen(groupId: number) {
  if (openGroups.value[groupId] !== undefined) return openGroups.value[groupId]
  return !collapseGroups.value
}

function setGroupOpen(groupId: number, value: boolean) {
  openGroups.value[groupId] = value
}

function toggleAllGroups() {
  const newState = allCollapsed.value
  for (const group of groups.value) {
    openGroups.value[group.id] = newState
  }
}

const managingGroups = ref(false)
const exportItems = actionVariablesItem()
const menuItems = computed(() => [
  [
    {
      label: order.value === 'desc' ? 'Show oldest first' : 'Show newest first',
      icon: 'lucide:arrow-up-down',
      onSelect: () => {
        order.value = order.value === 'desc' ? 'asc' : 'desc'
      },
    },
    ...(groups.value.length
      ? [{ label: allCollapsed.value ? 'Expand all groups' : 'Collapse all groups', icon: allCollapsed.value ? 'lucide:chevrons-up-down' : 'lucide:chevrons-down-up', onSelect: toggleAllGroups }]
      : []),
    {
      label: 'Manage groups',
      icon: 'lucide:folder',
      onSelect: () => {
        managingGroups.value = true
      },
    },
  ],
  exportItems.value,
])

const toggleVariable = (variable: Variable, event?: MouseEvent) => {
  const filteredIndex = filteredVariables.value.findIndex(v => v.id === variable.id)

  if (event?.shiftKey && lastSelectedIndex.value !== null) {
    const startIndex = Math.min(lastSelectedIndex.value, filteredIndex)
    const endIndex = Math.max(lastSelectedIndex.value, filteredIndex)
    const newSelection = filteredVariables.value.slice(startIndex, endIndex + 1)
    selectedVariables.value = Array.from(
      new Map(
        [...selectedVariables.value, ...newSelection].map(item => [item.id, item])
      ).values()
    )
  } else {
    if (!isVariableSelected(variable)) {
      selectedVariables.value.push(variable)
    } else {
      selectedVariables.value = selectedVariables.value.filter((v) => v.id !== variable.id)
    }
    lastSelectedIndex.value = filteredIndex
  }
}

const isVariableSelected = (variable: Variable) => {
  return selectedVariables.value.some((v) => v.id === variable.id)
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-wrap items-center gap-2 py-4">
      <UInput
        v-model="searchTerm"
        size="sm"
        placeholder="Search variables"
        aria-label="Search variables"
        icon="lucide:search"
        class="w-full sm:w-56"
      />
      <USelectMenu
        v-model="selectedEnvironment"
        multiple
        size="sm"
        :items
        class="w-40 max-sm:flex-1"
        placeholder="All environments"
        aria-label="Filter by environment"
      />
      <div class="ml-auto flex items-center gap-2">
        <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
          <UButton variant="ghost" size="sm" icon="lucide:ellipsis" aria-label="Sort, group and export" />
        </UDropdownMenu>
        <UButton
          size="sm"
          variant="subtle"
          color="neutral"
          icon="lucide:plus"
          label="Add variables"
          :aria-expanded="creating"
          @click="creating = !creating"
        />
      </div>
    </div>

    <VariableGroupManager v-model:open="managingGroups" />

    <LazyVariableSelector v-if="selectedVariables.length" :variables />

    <VariableCreate v-if="creating && environments?.length" :environments @close="creating = false" />

    <!-- Only the first time: a refresh keeps the rows, and the form open in one of them. -->
    <div v-if="loading && !variables" class="panel divide-y divide-default">
      <div class="h-9 bg-muted" />
      <div v-for="i in 5" :key="i" class="flex h-11 items-center px-(--app-gutter)">
        <USkeleton class="h-3 w-48" />
      </div>
    </div>
    <template v-else>
      <UEmpty
        v-if="!groupedVariables.length && !creating"
        :icon="isFiltered ? 'lucide:search-x' : 'lucide:braces'"
        :title="isFiltered ? 'No matching variables' : 'No variables yet'"
        :description="isFiltered ? 'Try another name or environment.' : 'Add them one by one, or import a .env file.'"
        :actions="isFiltered ? [] : [{ label: 'Add variables', size: 'sm', color: 'neutral', onClick: () => { creating = true } }]"
        class="panel hatch-empty rounded-none py-20"
        variant="naked"
      />
      <div v-else class="panel overflow-x-auto" :style="{ '--columns': `minmax(15rem,1fr) repeat(${environments?.length ?? 0},8rem) 7.5rem 3.5rem` }">
        <div class="min-w-fit">
          <div class="grid grid-cols-(--columns) items-stretch border-b border-default bg-muted text-xs font-medium text-muted max-md:hidden">
            <span class="py-2.5 pl-(--app-gutter)">Name</span>
            <span v-for="{ env, set } in coverage" :key="env.id" class="flex min-w-0 items-center gap-1.5 border-l border-default px-3 py-2.5">
              <UTooltip v-if="env.isProduction" text="Marked as production">
                <UIcon name="lucide:shield-check" class="size-3.5 shrink-0 text-highlighted" />
              </UTooltip>
              <span class="truncate" :title="env.name">{{ capitalize(env.name) }}</span>
              <span class="ml-auto font-normal text-dimmed tabular-nums" :title="`${set} of ${variables?.length} variables have a value`">{{ set }}</span>
            </span>
            <span class="border-l border-default px-3 py-2.5">Updated</span>
          </div>
          <UCollapsible
            v-for="{ group, variables: groupVars } in groupedVariables"
            :key="group?.id ?? 'ungrouped'"
            :open="!group || isGroupOpen(group.id)"
            :unmount-on-hide="false"
            class="not-last:border-b not-last:border-default"
            @update:open="value => { if (group) setGroupOpen(group.id, value) }"
          >
            <button v-if="group" class="flex w-full cursor-pointer items-center gap-2 bg-muted px-(--app-gutter) py-2 text-left text-sm outline-inverted/40 select-none focus-visible:outline-2 focus-visible:-outline-offset-2" type="button">
              <UIcon
                name="lucide:chevron-right"
                class="size-4 shrink-0 text-muted transition-transform duration-200"
                :class="{ 'rotate-90': isGroupOpen(group.id) }"
              />
              <h3 class="font-medium text-highlighted">
                {{ group.name }}
              </h3>
              <span class="text-muted tabular-nums">{{ groupVars.length }}</span>
              <span v-if="group.description" class="truncate text-dimmed">{{ group.description }}</span>
            </button>
            <!-- Without a title, these would look like they belong to the group above. -->
            <h3 v-else-if="groupedVariables.length > 1" class="bg-muted px-(--app-gutter) py-2 text-sm text-muted">
              Not in a group
            </h3>

            <template #content>
              <div class="divide-y divide-default" :class="{ 'border-t border-default': groupedVariables.length > 1 || group }">
                <VariableItem
                  v-for="variable in groupVars"
                  :key="variable.id"
                  :variable
                  :environments
                  :is-selected="isVariableSelected(variable)"
                  @toggle-selected="(e) => toggleVariable(variable, e)"
                />
              </div>
            </template>
          </UCollapsible>
        </div>
      </div>
    </template>

    <VariableInherited v-if="variables" :team-slug="(route.params.teamSlug as string)" :project-id="Number(projectId)" :variables />
  </div>
</template>
