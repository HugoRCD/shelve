<script setup lang="ts">
import type { Environment, Project, TeamSecret } from '@types'

/** Without `secret`, the form shares a new one. */
const props = defineProps<{ teamSlug: string; projects: Project[]; environments: Environment[]; secret?: TeamSecret }>()
const emits = defineEmits<{ close: [boolean]; saved: [] }>()

const key = ref(props.secret?.key ?? '')
const projectIds = ref<number[]>([...props.secret?.projectIds ?? []])
const values = ref<Record<number, string>>({})
const removed = ref<number[]>([])
const loading = ref(false)

const hasValue = (id: number) => !!props.secret?.environmentIds.includes(id) && !removed.value.includes(id)
const changes = computed(() => props.environments.flatMap(({ id }) => {
  const value = values.value[id]?.trim()
  if (value) return [{ environmentId: id, value }]
  return removed.value.includes(id) ? [{ environmentId: id, value: null }] : []
}))
const canSubmit = computed(() => props.secret ? true : !!key.value.trim() && changes.value.length > 0)

async function save() {
  loading.value = true
  try {
    const body = { projectIds: projectIds.value, values: changes.value }
    const path = `/api/teams/${props.teamSlug}/secrets`
    if (props.secret) await $fetch(`${path}/${props.secret.id}`, { method: 'PUT', body })
    else await $fetch(path, { method: 'POST', body: { ...body, key: key.value.trim() } })
    toast.success(props.secret ? 'Secret updated' : 'Secret shared')
    emits('saved')
    emits('close', true)
  } catch (error: any) {
    const reason = error.data?.statusMessage
    toast.error(reason === 'ENV_PROTECTED' ? error.data.message : error.statusCode === 400 ? 'Use letters, digits and underscores in the name' : reason || 'Failed to save the secret')
  }
  loading.value = false
}
</script>

<template>
  <UModal
    :title="secret ? secret.key : 'Share a secret'"
    :description="secret ? 'A change reaches every project below at once.' : 'One value for several projects. Change it here, and it changes for all of them.'"
    :close="{ onClick: () => emits('close', false) }"
  >
    <template #body>
      <form id="team-secret" class="flex flex-col gap-4" @submit.prevent="save">
        <UFormField v-if="!secret" label="Name" required>
          <UInput
            v-model="key"
            placeholder="OPENAI_API_KEY"
            autofocus
            autocomplete="off"
            maxlength="50"
            class="w-full"
            :ui="{ base: 'font-mono' }"
          />
        </UFormField>
        <UFormField label="Projects" help="A project that has its own value for this name keeps using it.">
          <USelectMenu
            v-model="projectIds"
            multiple
            value-key="value"
            :items="projects.map(({ id, name }) => ({ label: name, value: id }))"
            placeholder="Pick projects"
            class="w-full"
          />
        </UFormField>
        <fieldset class="flex flex-col gap-2">
          <legend class="mb-2 text-sm font-medium">
            Value in each environment
          </legend>
          <div v-for="{ id, name } in environments" :key="id" class="flex items-center gap-2">
            <label :for="`value-${id}`" class="w-28 shrink-0 truncate text-sm text-muted" :title="name">{{ name }}</label>
            <UInput
              :id="`value-${id}`"
              v-model="values[id]"
              type="password"
              autocomplete="off"
              :placeholder="hasValue(id) ? 'Saved. Type to replace it' : 'No value'"
              class="min-w-0 flex-1"
            />
            <UButton
              v-if="hasValue(id) && !values[id]"
              variant="ghost"
              color="neutral"
              icon="lucide:x"
              :aria-label="`Remove the ${name} value`"
              @click="removed.push(id)"
            />
          </div>
        </fieldset>
      </form>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton variant="ghost" label="Cancel" @click="emits('close', false)" />
        <UButton type="submit" form="team-secret" :loading :disabled="!canSubmit" :label="secret ? 'Save' : 'Share secret'" />
      </div>
    </template>
  </UModal>
</template>
