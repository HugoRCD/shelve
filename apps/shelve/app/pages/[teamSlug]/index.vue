<script setup lang="ts">
const route = useRoute()
const teamSlug = computed(() => route.params.teamSlug as string)
const projects = useProjects(teamSlug.value)
const team = useTeam()

if (!projects.value)
  await useProjectsService().fetchProjects()

useSeoMeta({
  title: 'Projects'
})
</script>

<template>
  <PageSection title="Projects" :description="`Everything ${team?.name ?? 'your team'} keeps on the shelf.`">
    <template #actions>
      <UButton
        size="sm"
        variant="subtle"
        color="neutral"
        icon="lucide:plus"
        :to="`/${teamSlug}/projects/create`"
        label="Create project"
      />
    </template>

    <ul v-if="projects?.length" class="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="project in projects" :key="project.id" class="min-w-0">
        <ProjectItem :project />
      </li>
      <!-- The next free place on the shelf. -->
      <li>
        <NuxtLink
          :to="`/${teamSlug}/projects/create`"
          aria-label="Create project"
          class="hatch flex h-full min-h-38 items-center justify-center rounded-lg border border-dashed border-accented text-muted outline-inverted/40 transition-colors hover:border-inverted/40 hover:text-highlighted focus-visible:outline-2"
        >
          <span class="flex size-10 items-center justify-center rounded-lg bg-default ring ring-default">
            <UIcon name="lucide:plus" class="size-4.5" />
          </span>
        </NuxtLink>
      </li>
    </ul>
    <UEmpty
      v-else
      icon="lucide:layout-grid"
      title="No projects yet"
      description="A project holds the variables of one app."
      class="panel hatch-empty rounded-none py-20"
      variant="naked"
    />

    <CliInstall />
  </PageSection>
</template>
