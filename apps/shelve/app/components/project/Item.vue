<script setup lang="ts">
import type { Project } from '@types'

const { project } = defineProps<{
  project: Project
}>()

const route = useRoute()
const teamSlug = route.params.teamSlug as string

// `owner/name` on GitHub.
const githubRepository = computed(() => project.repository?.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1])
const repository = computed(() => githubRepository.value ?? project.repository?.replace(/^https?:\/\//, ''))
</script>

<template>
  <NuxtLink
    :to="`/${teamSlug}/projects/${project.id}/variables`"
    class="slab group flex h-full min-h-38 flex-col text-sm outline-inverted/40 focus-visible:outline-2"
  >
    <span class="flex flex-1 items-start gap-3.5 p-5">
      <UAvatar :src="project.logo" :alt="project.name" size="xl" class="rounded-lg ring ring-default" />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-base/5 font-medium text-highlighted">{{ project.name }}</span>
        <span v-if="project.description" class="mt-1 line-clamp-2 text-muted" :title="project.description">{{ project.description }}</span>
      </span>
      <UIcon name="lucide:arrow-up-right" class="size-4 shrink-0 text-dimmed group-hover:text-highlighted" />
    </span>
    <span class="flex h-11 items-center justify-between gap-4 border-t border-default px-5 text-muted">
      <span class="flex min-w-0 items-center gap-2">
        <template v-if="repository">
          <UIcon :name="githubRepository ? 'simple-icons:github' : 'lucide:git-branch'" class="size-3.5 shrink-0" />
          <span class="truncate">{{ repository }}</span>
        </template>
        <span v-else class="text-dimmed">No repository</span>
      </span>
      <RelativeTime :date="project.updatedAt" label="Last updated" />
    </span>
  </NuxtLink>
</template>
