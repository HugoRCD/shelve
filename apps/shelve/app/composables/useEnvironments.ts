import { type Environment, type Team, TeamRole } from '@types'

export function useEnvironmentsService() {
  const route = useRoute()
  const environments = useEnvironments()
  const { user } = useAuth()
  /** The names an admin still has to mark as production or not. */
  const unreviewed = useState<string[]>('unreviewed-environments', () => [])
  const loading = ref(false)
  const createLoading = ref(false)
  const updateLoading = ref(false)
  const deleteLoading = ref(false)
  const teamSlug = route.params.teamSlug as string

  async function fetchEnvironments() {
    loading.value = true
    try {
      environments.value = await $fetch<Environment[]>(`/api/teams/${teamSlug}/environments`)
    } catch (error) {
      toast.error('Failed to fetch environments')
    }
    loading.value = false
  }

  async function fetchUnreviewed({ slug, members }: Team) {
    // The team role itself: `useTeamRole()` treats platform admins as owners, but the route doesn't.
    const role = members.find(({ userId }) => userId === user.value?.id)?.role
    unreviewed.value = hasAccess(role, TeamRole.ADMIN)
      ? await $fetch<string[]>(`/api/teams/${slug}/production-review`).catch(() => [])
      : []
  }

  async function createEnvironment(name: string, isProduction: boolean) {
    createLoading.value = true
    try {
      await $fetch(`/api/teams/${teamSlug}/environments`, {
        method: 'POST',
        body: {
          name,
          isProduction
        },
      })
    } finally {
      createLoading.value = false
    }
  }

  async function updateEnvironment(environment: Environment) {
    if (!environment.name) {
      toast.error('Environment name is required')
      return
    }
    updateLoading.value = true
    try {
      await $fetch(`/api/teams/${teamSlug}/environments/${environment.id}`, {
        method: 'PUT',
        body: {
          name: environment.name,
          isProduction: environment.isProduction
        },
      })
    } finally {
      updateLoading.value = false
    }
  }

  async function deleteEnvironment(environment: Environment) {
    deleteLoading.value = true
    try {
      await $fetch(`/api/teams/${teamSlug}/environments/${environment.id}`, {
        method: 'DELETE',
      })
    } catch (error) {
      toast.error('Failed to delete environment')
    }
    deleteLoading.value = false
  }

  return {
    environments,
    unreviewed,
    loading,
    createLoading,
    updateLoading,
    deleteLoading,
    fetchEnvironments,
    fetchUnreviewed,
    createEnvironment,
    updateEnvironment,
    deleteEnvironment,
  }
}
