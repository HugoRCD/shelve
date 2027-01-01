<script setup lang="ts">
import { TeamRole } from '@types'
import { useCurrentLoading } from '~/composables/useProjects'
import type { FormSubmitEvent } from '#ui/types'
import { type UpdateProjectSchema, updateProjectSchema } from '~/utils/zod/project'

const route = useRoute()
const projectId = route.params.projectId as string
const project = useProject(projectId)

const currentLoading = useCurrentLoading()

const teamRole = useTeamRole()
const canUpdate = computed(() => hasAccess(teamRole.value, TeamRole.ADMIN))

const protectedEnvironmentsTextInput = ref('')

watch(
  () => project.value?.syncPolicy?.protectedEnvironments,
  (names) => {
    protectedEnvironmentsTextInput.value = (names ?? []).join(', ')
  },
  { immediate: true },
)

function applyProtectedEnvironmentsFromInput() {
  if (!project.value) return
  const names = protectedEnvironmentsTextInput.value.split(',').map(s => s.trim()).filter(Boolean)
  project.value.syncPolicy = {
    ...project.value.syncPolicy,
    protectedEnvironments: names.length ? names : undefined,
  }
}

async function onSubmit(event: FormSubmitEvent<UpdateProjectSchema>) {
  await useProjectsService().updateProject(event.data)
}

useSeoMeta({
  title: () => project.value?.name,
  titleTemplate: () => `Settings - %s project - Shelve`
})

definePageMeta({
  title: 'Project Settings',
})

// Links from other pages point at the field to fill in.
const highlight = (hash: string) => route.hash === hash ? 'rounded-lg p-3 -m-3 ring ring-accented bg-muted' : undefined
</script>

<template>
  <UForm v-if="project" :state="project" :schema="updateProjectSchema" class="flex flex-col" @submit="onSubmit">
    <SettingsCard title="Quick links" description="Shown at the top of the project. The repository also enables GitHub sync.">
      <template v-if="currentLoading">
        <USkeleton v-for="i in 3" :key="i" class="h-14" />
      </template>
      <template v-else>
        <UFormField name="repository" label="Repository" :class="highlight('#repository')">
          <div class="flex items-center gap-2">
            <UInput v-model="project.repository" placeholder="https://github.com/acme/app" class="w-full" :disabled="!canUpdate" />
            <ProjectRepoSelector v-model="project.repository" />
          </div>
        </UFormField>
        <UFormField name="projectManager" label="Project manager">
          <UInput v-model="project.projectManager" placeholder="https://linear.app/acme" class="w-full" :disabled="!canUpdate" />
        </UFormField>
        <UFormField name="homepage" label="Homepage">
          <UInput v-model="project.homepage" placeholder="https://acme.com" class="w-full" :disabled="!canUpdate" />
        </UFormField>
      </template>
    </SettingsCard>

    <SettingsCard id="sync-policy" title="Sync policy" description="Block pushes from the CLI and the API to sensitive environments.">
      <UFormField
        name="syncPolicy.protectedEnvironments"
        label="Protected environments"
        :class="highlight('#sync-policy')"
      >
        <UInput
          v-model="protectedEnvironmentsTextInput"
          class="w-full"
          :disabled="!canUpdate"
          placeholder="production, preview"
          @blur="applyProtectedEnvironmentsFromInput"
        />
        <template #help>
          Names separated by commas. Same as <code class="font-mono text-xs">sync.protectedEnvironments</code> in shelve.json.
        </template>
      </UFormField>
    </SettingsCard>

    <SettingsCard id="variable-prefix" title="Variable prefixes" description="Offered as shortcuts when you add a variable.">
      <USkeleton v-if="currentLoading" class="h-20" />
      <UFormField v-else label="Prefixes" :class="highlight('#variable-prefix')">
        <UTextarea
          v-model="project.variablePrefix"
          class="w-full"
          :ui="{ base: 'font-mono' }"
          placeholder="NUXT_PUBLIC_, REACT_APP_"
          :disabled="!canUpdate"
          :rows="3"
        />
        <template #help>
          Separated by commas.
        </template>
      </UFormField>
    </SettingsCard>

    <UButton v-if="canUpdate" type="submit" loading-auto label="Save" class="my-5 self-end" />
  </UForm>
</template>
