<script setup lang="ts">
import type { Project } from '@types'

const { project } = defineProps<{
  project: Project
}>()

const route = useRoute()
const teamSlug = route.params.teamSlug as string

const active = useState('active-project')

// `owner/name`, or nothing when the repository is hosted elsewhere.
const repository = computed(() => project.repository?.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1])
</script>

<template>
  <NuxtLink
    :to="`/${teamSlug}/projects/${project.id}/variables`"
    class="slot group flex min-h-32 flex-col justify-between gap-6 p-(--app-gutter) outline-inverted/40 focus-visible:outline-2 focus-visible:-outline-offset-2"
    @click="active = project.id"
  >
    <div class="flex min-w-0 items-start gap-3.5">
      <UAvatar :src="project.logo" :alt="project.name" size="lg" class="rounded-md ring ring-default" />
      <div class="min-w-0 flex-1">
        <h3 class="truncate text-sm font-medium text-highlighted" :class="{ active: active === project.id }">
          {{ project.name }}
        </h3>
        <p v-if="project.description" class="truncate text-sm text-muted" :class="{ active: active === project.id }">
          {{ project.description }}
        </p>
      </div>
      <UIcon name="lucide:arrow-up-right" class="size-4 shrink-0 self-start text-dimmed transition-colors group-hover:text-highlighted" />
    </div>
    <div class="flex h-5 min-w-0 items-center justify-between gap-4 text-xs text-dimmed">
      <span v-if="repository" class="flex min-w-0 items-center gap-1.5">
        <UIcon name="simple-icons:github" class="size-3.5 shrink-0" />
        <span class="truncate">{{ repository }}</span>
      </span>
      <DatePopover :date="project.updatedAt" label="Last updated" class="ml-auto shrink-0 text-xs! text-dimmed!" />
    </div>
  </NuxtLink>
</template>

<style scoped>
h3.active {
  view-transition-name: project-name;
}

p.active {
  view-transition-name: project-description;
}
</style>
