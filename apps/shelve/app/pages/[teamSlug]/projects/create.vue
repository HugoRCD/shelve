<script setup lang="ts">
import type { GitHubRepo } from '@types'
import type { FormSubmitEvent } from '#ui/types'
import { type CreateProjectSchema, createProjectSchema } from '~/utils/zod/project'

const repoToImport = ref<GitHubRepo | undefined>(undefined)

const state = ref<Partial<CreateProjectSchema>>({
  name: undefined,
  description: undefined,
  logo: undefined,
  repository: undefined,
  projectManager: undefined,
  homepage: undefined,
  variablePrefix: undefined,
})

const { createProject } = useProjectsService()

async function onSubmit(event: FormSubmitEvent<CreateProjectSchema>) {
  await createProject(event.data)
}

function importProject() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json'
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (e) => {
        const content = e.target?.result
        if (typeof content === 'string') {
          const data = JSON.parse(content)
          state.value = {
            ...state.value,
            ...data,
          }
        }
      }
      reader.readAsText(file)
    }
  }
  input.click()
}

useSeoMeta({
  title: 'Create New Project',
  description: 'Create a new project in Shelve',
})

watch(repoToImport, (newRepo) => {
  if (newRepo) {
    state.value.repository = newRepo.html_url || undefined
    state.value.name = newRepo.name || undefined
    state.value.description = newRepo.description || undefined
    state.value.logo = newRepo.owner.avatar_url || undefined
    state.value.homepage = newRepo.homepage || undefined
  }
})

function reset() {
  state.value = {
    name: undefined,
    description: undefined,
    logo: undefined,
    repository: undefined,
    homepage: undefined,
    projectManager: undefined,
    variablePrefix: undefined,
  }
}
</script>

<template>
  <PageSection title="New project" description="Only the name is required. You can change everything later.">
    <template #actions>
      <UButton size="sm" variant="outline" icon="lucide:file-up" label="Import JSON" @click="importProject" />
      <ProjectRepoSelector v-model:full-repo="repoToImport">
        <UButton size="sm" variant="outline" icon="simple-icons:github" label="Import from GitHub" />
      </ProjectRepoSelector>
    </template>

    <UForm :state :schema="createProjectSchema" class="flex flex-col" @submit="onSubmit">
      <SettingsCard title="Details" description="How the project appears to your team.">
        <UFormField name="name" label="Name" required>
          <UInput v-model="state.name" class="w-full" autofocus />
        </UFormField>
        <UFormField name="description" label="Description">
          <UTextarea v-model="state.description" class="w-full" :rows="2" autoresize />
        </UFormField>
        <UFormField name="logo" label="Logo" help="The address of an image.">
          <div class="flex items-center gap-2">
            <UAvatar :src="state.logo" :alt="state.name" icon="lucide:image" class="rounded-md ring ring-default" />
            <UInput v-model="state.logo" class="w-full" />
          </div>
        </UFormField>
      </SettingsCard>

      <SettingsCard title="Quick links" description="Shown at the top of the project. The repository also enables GitHub sync.">
        <UFormField name="repository" label="Repository">
          <div class="flex items-center gap-2">
            <UInput v-model="state.repository" placeholder="https://github.com/acme/app" class="w-full" />
            <ProjectRepoSelector v-model="state.repository" />
          </div>
        </UFormField>
        <UFormField name="projectManager" label="Project manager">
          <UInput v-model="state.projectManager" placeholder="https://linear.app/acme" class="w-full" />
        </UFormField>
        <UFormField name="homepage" label="Homepage">
          <UInput v-model="state.homepage" placeholder="https://acme.com" class="w-full" />
        </UFormField>
      </SettingsCard>

      <div class="flex justify-end gap-2 py-5">
        <UButton variant="ghost" label="Reset" @click="reset" />
        <UButton type="submit" loading-auto label="Create project" />
      </div>
    </UForm>
  </PageSection>
</template>
