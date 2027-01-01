<script setup lang="ts">
import { TeamRole } from '@types'
import { ConfirmModal } from '#components'

const { updateTeam, deleteTeam } = useTeamsService()

const updateLoading = ref(false)

const team = useTeam()
const teamRole = useTeamRole()
const newSlug = ref(team.value.slug)

const canDelete = computed(() => hasAccess(teamRole.value, TeamRole.OWNER))
const canUpdate = computed(() => hasAccess(teamRole.value, TeamRole.ADMIN))

function updateCurrentTeam() {
  updateLoading.value = true
  toast.promise(updateTeam({ ...team.value, slug: newSlug.value }), {
    loading: 'Updating team...',
    success: 'Team updated successfully',
    error: (data: any) => data.statusMessage || 'Error updating team',
  })
  updateLoading.value = false
}

const overlay = useOverlay()
const modal = overlay.create(ConfirmModal)

function deleteCurrentTeam() {
  modal.open({
    title: 'Delete Team',
    description: 'Are you sure you want to delete this team?',
    danger: true,
    onSuccess: () => {
      toast.promise(deleteTeam(), {
        loading: 'Deleting team...',
        success: 'Team deleted successfully',
        error: 'Error deleting team',
      })
    },
  })
}

useSeoMeta({
  title: 'Settings',
})

definePageMeta({
  title: 'Settings',
})
</script>

<template>
  <div v-if="team" class="flex flex-col">
    <form @submit.prevent="updateCurrentTeam">
      <SettingsCard title="General" description="How this team appears in Shelve, and how the CLI finds it.">
        <UFormField label="Name">
          <UInput v-model="team.name" :disabled="!canUpdate" class="w-full" />
        </UFormField>
        <UFormField label="Slug" help="The CLI uses it to find your team.">
          <UFieldGroup class="w-full">
            <UBadge color="neutral" variant="outline" label="shelve.cloud/" class="px-2.5 text-sm font-normal text-muted" />
            <UInput v-model="newSlug" class="w-full" :disabled="!canUpdate" />
            <UButton color="neutral" variant="outline" icon="lucide:copy" aria-label="Copy the slug" @click="copyToClipboard(team.slug)" />
          </UFieldGroup>
        </UFormField>
        <UFormField label="Logo" help="The address of an image.">
          <div class="flex items-center gap-2">
            <UAvatar :src="team.logo" :alt="team.name" class="rounded-md ring ring-default" />
            <UInput v-model="team.logo" :disabled="!canUpdate" class="w-full" />
          </div>
        </UFormField>
        <template v-if="canUpdate" #footer>
          <UButton type="submit" size="sm" :loading="updateLoading" label="Save" />
        </template>
      </SettingsCard>
    </form>

    <SettingsCard v-if="canDelete" title="Delete team" description="Removes its projects, environments and secrets for everyone. This can't be undone.">
      <UButton
        color="error"
        variant="subtle"
        size="sm"
        icon="lucide:trash-2"
        label="Delete team"
        class="self-start md:self-end"
        @click="deleteCurrentTeam"
      />
    </SettingsCard>
  </div>
</template>
