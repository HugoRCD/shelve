<script setup lang="ts">
import type { PersonalSecret } from '@types'

/** Without `secret`, the form adds a new one. */
const props = defineProps<{ secret?: PersonalSecret }>()
const emits = defineEmits<{ close: [boolean]; saved: [] }>()

const key = ref(props.secret?.key ?? '')
const value = ref('')
const inOwnAgents = ref(props.secret?.inOwnAgents ?? false)
const loading = ref(false)
const canSubmit = computed(() => !!props.secret || (!!key.value.trim() && !!value.value.trim()))

async function save() {
  loading.value = true
  try {
    if (props.secret) {
      await $fetch(`/api/user/secrets/${props.secret.id}`, { method: 'PATCH', body: { value: value.value.trim() || undefined, inOwnAgents: inOwnAgents.value } })
    } else {
      await $fetch('/api/user/secrets', { method: 'POST', body: { key: key.value.trim(), value: value.value, inOwnAgents: inOwnAgents.value } })
    }
    toast.success(props.secret ? 'Secret updated' : 'Secret added')
    emits('saved')
    emits('close', true)
  } catch (error: any) {
    toast.error(error.statusCode === 400 ? 'Use letters, digits and underscores in the name' : error.data?.statusMessage || 'Failed to save the secret')
  }
  loading.value = false
}
</script>

<template>
  <UModal
    :title="secret ? secret.key : 'Add your own secret'"
    description="Only you use it, in every project outside production. It wins over the project's value."
    :close="{ onClick: () => emits('close', false) }"
  >
    <template #body>
      <form id="personal-secret" class="flex flex-col gap-4" @submit.prevent="save">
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
        <UFormField label="Value" :required="!secret">
          <UInput v-model="value" type="password" autocomplete="off" :placeholder="secret ? 'Saved. Type to replace it' : 'Value'" class="w-full" />
        </UFormField>
        <UCheckbox
          v-model="inOwnAgents"
          label="Use it in Amp threads I start"
          description="Only in projects that trust the Amp agent, and never when someone else can write in the thread."
        />
      </form>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton variant="ghost" label="Cancel" @click="emits('close', false)" />
        <UButton type="submit" form="personal-secret" :loading :disabled="!canSubmit" :label="secret ? 'Save' : 'Add secret'" />
      </div>
    </template>
  </UModal>
</template>
