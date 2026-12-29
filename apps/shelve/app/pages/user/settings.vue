<script setup lang="ts">

const reduceMotion = useCookie<boolean>('reduceMotion', {
  watch: true,
})

const autoUppercase = useCookie<boolean>('autoUppercase', {
  watch: true,
  default: () => true,
})

const syncWithGitHub = useCookie<boolean>('syncWithGitHub', {
  watch: true,
  default: () => false,
})

const collapseGroups = useCookie<boolean>('collapseGroups', {
  watch: true,
  default: () => false,
})

function setPrefersReducedMotion() {
  if (reduceMotion.value) {
    document.documentElement.setAttribute('data-reduce-motion', 'reduce')
  } else {
    document.documentElement.removeAttribute('data-reduce-motion')
  }
}

const themes = [
  { value: 'light', label: 'Light', icon: 'lucide:sun' },
  { value: 'dark', label: 'Dark', icon: 'lucide:moon' },
  { value: 'system', label: 'System', icon: 'lucide:monitor' },
]

const settingsOptions = ref([
  {
    id: 'autoUppercase',
    title: 'Auto uppercase',
    description: 'Write variable names in uppercase as you add them.',
    modelValue: autoUppercase,
  },
  {
    id: 'syncWithGitHub',
    title: 'Sync with GitHub',
    description: 'Send new variables to your GitHub secrets by default.',
    modelValue: syncWithGitHub,
  },
  {
    id: 'collapseGroups',
    title: 'Collapse groups by default',
    description: 'Keep variable groups closed when you open a project.',
    modelValue: collapseGroups,
  },
  {
    id: 'reduceMotion',
    title: 'Reduce motion',
    description: 'Remove transitions and animations.',
    modelValue: reduceMotion,
  }
])

watch(reduceMotion, () => {
  setPrefersReducedMotion()
})

useSeoMeta({
  title: 'Settings',
})

definePageMeta({
  title: 'Settings',
})
</script>

<template>
  <PageSection title="Account" description="These settings apply to this browser only.">
    <template #tabs>
      <NavigationTabs where="user" />
    </template>

    <div class="panel divide-y divide-default">
      <div v-for="option in settingsOptions" :key="option.id" class="flex items-center justify-between gap-6 px-(--app-gutter) py-4">
        <label :for="option.id" class="min-w-0">
          <span class="block text-sm font-medium text-highlighted">{{ option.title }}</span>
          <span class="block text-sm text-pretty text-muted">{{ option.description }}</span>
        </label>
        <USwitch :id="option.id" v-model="option.modelValue" />
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-(--app-gutter) py-4">
        <div>
          <p class="text-sm font-medium text-highlighted">
            Theme
          </p>
          <p class="text-sm text-muted">
            How Shelve looks to you.
          </p>
        </div>
        <UTabs v-model="$colorMode.preference" :items="themes" :content="false" size="sm" />
      </div>
    </div>
  </PageSection>
</template>
