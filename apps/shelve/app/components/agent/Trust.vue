<script setup lang="ts">
import type { Environment, Project } from '@types'

const props = defineProps<{ teamSlug: string }>()
const emits = defineEmits<{ trust: [] }>()

const open = ref(false)
const identity = ref('')
const projectId = ref<number>()
const environmentIds = ref<number[]>([])
const projects = ref<Project[]>([])
const environments = ref<Environment[]>([])
const loading = ref(false)

const toItems = (list: { id: number; name: string }[]) => list.map(({ id, name }) => ({ label: name, value: id }))

watch(open, async (value) => {
  if (!value) return
  identity.value = ''
  projectId.value = undefined
  environmentIds.value = []
  try {
    [projects.value, environments.value] = await Promise.all([
      $fetch<Project[]>(`/api/teams/${props.teamSlug}/projects`),
      $fetch<Environment[]>(`/api/teams/${props.teamSlug}/environments`),
    ])
  } catch {
    toast.error('Failed to load projects and environments')
  }
})

const canSubmit = computed(() => !!identity.value.trim() && !!projectId.value && environmentIds.value.length > 0)

async function trust() {
  loading.value = true
  try {
    await $fetch(`/api/teams/${props.teamSlug}/agents`, {
      method: 'POST',
      body: { identity: identity.value.trim(), projectId: projectId.value, environmentIds: environmentIds.value },
    })
    toast.success('Agent trusted')
    open.value = false
    emits('trust')
  } catch (error: any) {
    toast.error(error.statusCode === 400 ? 'This is not an identity Shelve knows' : error.data?.statusMessage || 'Failed to trust the agent')
  }
  loading.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Trust an agent"
    description="Every agent with this identity can read the secrets you pick, without an API key."
  >
    <UButton
      variant="subtle"
      color="neutral"
      size="sm"
      icon="lucide:plus"
      class="shrink-0"
      label="Trust an agent"
    />

    <template #body>
      <div class="flex flex-col gap-4">
        <UFormField label="Agent identity" required>
          <UTextarea
            v-model="identity"
            placeholder="amp:workspace:…:project:…"
            :rows="2"
            autoresize
            autofocus
            class="w-full font-mono"
          />
          <template #help>
            Run <code>npx @shelve/cli doctor</code> inside the agent to get it, or open the link it shows. Only paste an identity from an agent you started yourself.
          </template>
        </UFormField>
        <UFormField label="Project" required>
          <USelectMenu v-model="projectId" value-key="value" :items="toItems(projects)" placeholder="Pick a project" class="w-full" />
        </UFormField>
        <UFormField label="Environments" required>
          <USelectMenu
            v-model="environmentIds"
            multiple
            value-key="value"
            :items="toItems(environments)"
            placeholder="Pick environments"
            class="w-full"
          />
        </UFormField>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton variant="ghost" label="Cancel" @click="open = false" />
        <UButton :loading :disabled="!canSubmit" label="Trust agent" @click="trust" />
      </div>
    </template>
  </UModal>
</template>
