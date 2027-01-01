<script setup lang="ts">
import type { CreateVariablesInput, Environment } from '@types'

const { environments } = defineProps<{
  environments: Environment[]
}>()
const emit = defineEmits<{ close: [] }>()

const { createLoading, createVariables } = useVariablesService()
const { repos, apps } = useGitHub()

const route = useRoute()
const projectId = route.params.projectId as string

const {
  variablesInput,
  variablesToCreate,
  selectedEnvironments,
  environmentIds,
  autoUppercase,
  syncWithGitHub,
  addVariable,
  removeVariable,
  resetForm,
} = useVariableForm(+projectId, environments)

const {
  dropZoneRef,
  isOverDropZone,
  fileInputRef,
  border,
  handleFileUpload,
  triggerFileInput,
} = useFileHandling((vars) => {
  variablesToCreate.value = vars.length
  variablesInput.value.variables = vars
})

function validateVariables(variables: CreateVariablesInput['variables']) {
  const groupedValues: { [key: string]: Set<string> } = {}
  variables.forEach(variable => {
    const { key, value } = variable
    if (!groupedValues[key]) {
      groupedValues[key] = new Set([value])
    } else {
      groupedValues[key].add(value)
    }
  })

  for (const key in groupedValues) {
    if (groupedValues[key]!.size > 1) {
      toast.error(`The key "${key}" has multiple values`, {
        closeButton: true,
        duration: Infinity,
      })
      return false
    }
  }
  return true
}

async function handleCreateVariables() {
  if (environmentIds.value.length === 0) {
    toast.error('Please select at least one environment')
    return
  }
  if (!validateVariables(variablesInput.value.variables)) return
  const created = await createVariables({
    ...variablesInput.value,
    syncWithGitHub: syncWithGitHub.value,
  })
  // Keep what was typed when nothing was saved, e.g. a GitHub sync that needs a GitHub sign-in.
  if (!created) return
  resetForm()
  emit('close')
}

const handlePasswordGenerated = (password: string, index: number) => variablesInput.value.variables[index]!.value = password
</script>

<template>
  <form id="varCreation" @submit.prevent="handleCreateVariables">
    <div
      ref="dropZoneRef"
      class="panel relative overflow-hidden bg-default"
      :class="border"
    >
      <div v-if="isOverDropZone" class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-default/90">
        <UIcon name="lucide:file-up" class="size-6 text-highlighted" />
        <p class="text-sm font-medium text-highlighted">
          Drop your .env file here
        </p>
      </div>

      <div class="flex flex-wrap items-start justify-between gap-3 px-(--app-gutter) pt-5">
        <div>
          <h3 class="text-sm font-medium text-highlighted">
            Add variables
          </h3>
          <p class="text-sm text-muted">
            Type them, paste the content of a .env file, or drop the file here.
          </p>
        </div>
        <input ref="fileInputRef" type="file" accept="text" class="hidden" @change="handleFileUpload">
        <UButton label="Import .env" size="sm" variant="outline" icon="lucide:file-up" @click="triggerFileInput" />
      </div>

      <div class="flex flex-col gap-2 px-(--app-gutter) py-4">
        <div
          v-for="variable in variablesToCreate"
          :key="variable"
          class="flex items-start gap-2 max-sm:border-b max-sm:border-default max-sm:pb-3"
        >
          <div class="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
            <div class="flex items-start gap-1">
              <UInput
                v-model="variablesInput.variables[variable - 1]!.key"
                required
                class="w-full"
                :ui="{ base: 'font-mono' }"
                placeholder="API_KEY"
                :aria-label="`Name of variable ${variable}`"
              />
              <VariablePrefix v-model="variablesInput.variables[variable - 1]!.key" />
            </div>
            <div class="flex items-start gap-1">
              <UTextarea
                v-model="variablesInput.variables[variable - 1]!.value"
                required
                :rows="1"
                :maxrows="4"
                class="w-full"
                :ui="{ base: 'font-mono' }"
                autoresize
                placeholder="Value"
                :aria-label="`Value of variable ${variable}`"
              />
              <VariableGenerator @password-generated="handlePasswordGenerated($event, variable - 1)" />
            </div>
            <UInput
              v-model="variablesInput.variables[variable - 1]!.description"
              placeholder="Description (optional)"
              class="w-full"
              :aria-label="`Description of variable ${variable}`"
            />
          </div>
          <UButton icon="lucide:x" variant="ghost" :aria-label="`Remove variable ${variable}`" @click="removeVariable(variable - 1)" />
        </div>
        <UButton
          label="Add another"
          size="sm"
          variant="ghost"
          icon="lucide:plus"
          class="-ml-2.5 self-start"
          @click="addVariable"
        />
      </div>

      <div class="flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-default px-(--app-gutter) py-4">
        <fieldset class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <legend class="sr-only">
            Environments
          </legend>
          <UCheckbox
            v-for="env in environments"
            :key="env.id"
            v-model="selectedEnvironments[env.id]"
            :name="env.name"
            :label="capitalize(env.name)"
          />
        </fieldset>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-2 md:ml-auto">
          <UTooltip text="Api_Key becomes API_KEY">
            <USwitch v-model="autoUppercase" size="sm" label="Auto uppercase" />
          </UTooltip>
          <UTooltip :text="apps?.length ? 'Also send them to your GitHub secrets' : 'Connect GitHub in Integrations first'">
            <USwitch v-model="syncWithGitHub" size="sm" label="Sync with GitHub" :disabled="!apps || apps.length === 0" />
          </UTooltip>
        </div>
      </div>

      <div class="flex justify-end gap-2 border-t border-default bg-muted px-(--app-gutter) py-3">
        <UButton label="Cancel" size="sm" variant="ghost" @click="emit('close')" />
        <UButton label="Save" size="sm" :loading="createLoading" type="submit" />
      </div>
    </div>
  </form>
</template>
