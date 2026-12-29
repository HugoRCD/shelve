<script setup lang="ts">
const route = useRoute()
const teamSlug = computed(() => route.params.teamSlug as string)
const projects = useProjects(teamSlug.value)
const team = useTeam()

const { loading, fetchProjects } = useProjectsService()

if (!projects.value)
  await fetchProjects()

const light = usePointerLight()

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

    <div v-if="loading" class="panel grid sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="i in 3" :key="i" class="h-32 rounded-none" />
    </div>
    <div v-else-if="projects?.length" class="panel grid gap-px overflow-hidden sm:grid-cols-2 lg:grid-cols-3" @pointermove="light">
      <ProjectItem v-for="project in projects" :key="project.id" :project />
    </div>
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
