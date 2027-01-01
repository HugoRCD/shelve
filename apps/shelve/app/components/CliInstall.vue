<script setup lang="ts">
const { user, fetch } = useAuth()

const closed = ref(false)
const loading = ref(false)
async function installCli() {
  loading.value = true
  await $fetch('/api/user/cli', {
    method: 'POST',
  })
  await fetch()
  toast.success('Thank you for installing the Shelve CLI')
  loading.value = false
}

const pkg = '@shelve/cli'

const commands = [
  { label: 'npm', value: `npm install --save-dev ${pkg}` },
  { label: 'pnpm', value: `pnpm add --save-dev ${pkg}` },
  { label: 'bun', value: `bun add -d ${pkg}` },
  { label: 'yarn', value: `yarn add --dev ${pkg}` },
]
const manager = ref('npm')
const command = computed(() => commands.find(({ label }) => label === manager.value)!.value)

const copied = ref(false)

function copy(value: string) {
  copyToClipboard(value)
  copied.value = true

  setTimeout(() => {
    copied.value = false
  }, 2000)
}
</script>

<template>
  <div v-if="user && !user.cliInstalled && !closed" class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
    <div class="flex items-center gap-3 text-sm text-muted md:mr-auto">
      <span class="lit flex size-9 shrink-0 items-center justify-center rounded-md">
        <UIcon name="lucide:terminal" class="size-4 text-highlighted" />
      </span>
      <p><span class="font-medium text-highlighted">Install the CLI</span> to run your apps with these variables.</p>
    </div>
    <UFieldGroup size="sm" class="min-w-0 max-sm:w-full">
      <USelect v-model="manager" :items="commands.map(({ label }) => label)" aria-label="Package manager" class="w-20 shrink-0" />
      <UInput :model-value="command" readonly aria-label="Install command" class="min-w-0 flex-1 sm:w-68" :ui="{ base: 'font-mono md:text-xs' }" />
      <UButton
        color="neutral"
        variant="outline"
        :icon="copied ? 'lucide:check' : 'lucide:copy'"
        aria-label="Copy the command"
        @click="copy(command)"
      />
    </UFieldGroup>
    <div class="-mx-2.5 flex items-center">
      <UButton label="I've installed it" size="sm" variant="ghost" :loading @click="installCli" />
      <UButton label="Later" size="sm" variant="ghost" class="text-muted" @click="closed = true" />
    </div>
  </div>
</template>
