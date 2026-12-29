<script setup lang="ts">
import { IntegrationModal } from '#components'

const route = useRoute()

const integrations = [
  {
    name: 'GitHub',
    description: 'Sync secrets with GitHub Actions and repositories',
    icon: 'simple-icons:github',
    status: 'available'
  },
  {
    name: 'Vercel',
    description: 'Sync environment variables with Vercel projects',
    icon: 'simple-icons:vercel',
    status: 'soon'
  },
  {
    name: 'OpenAI',
    description: 'Store your OpenAI API keys for automated actions',
    icon: 'simple-icons:openai',
    status: 'soon'
  }
]

const { data: githubApps, refresh: refreshGithub } = await useFetch('/api/github/apps', {
  method: 'GET'
})

const { on: onIntegrationEvent } = useIntegrationEvents()

const isGithubConnected = computed(() => githubApps.value && githubApps.value.length > 0)

onMounted(() => {
  const integration = route.query.integration as string
  const setup = route.query.setup as string
  
  if (integration === 'github' && setup === 'success') {
    toast.success('GitHub integration connected successfully!', {
      description: 'You can now sync your environment variables with GitHub Actions',
      duration: 5000,
      action: {
        label: 'Got it',
        onClick: () => {}
      }
    })
    
    const router = useRouter()
    router.replace({ query: {} })
  }

  if (integration === 'github' && setup === 'signin-required') {
    toast.error('Could not connect GitHub', {
      description: 'Sign in to Shelve with the GitHub account that installed the app, then connect it again.',
      duration: 10000,
      action: { label: 'Sign in with GitHub', onClick: signInWithGithub },
    })
    useRouter().replace({ query: {} })
  }

  const unsubscribe = onIntegrationEvent((data) => {
    if (data.type === 'github') {
      refreshGithub()
    }
  })

  onUnmounted(() => {
    unsubscribe()
  })
})

const overlay = useOverlay()

function openIntegrationModal(integration: any) {
  if (integration.status === 'soon') {
    toast.info(`${integration.name} integration coming soon!`, {
      description: 'This integration is currently in development'
    })
    return
  }

  const modal = overlay.create(IntegrationModal)
  
  modal.open({
    integration,
    onConnected() {
      // Events are now handled globally via useIntegrationEvents
    },
  })
}

function getConnectionStatus(integrationName: string) {
  switch (integrationName.toLowerCase()) {
    case 'github':
      return isGithubConnected.value
    default:
      return false
  }
}

function getStatusBadge(integration: any) {
  if (integration.status === 'soon') {
    return { variant: 'subtle' as const, color: 'neutral' as const, label: 'Soon' }
  }
  
  if (getConnectionStatus(integration.name)) {
    return { variant: 'subtle' as const, color: 'success' as const, label: 'Connected' }
  }
  
  return { variant: 'subtle' as const, color: 'neutral' as const, label: 'Connect' }
}

useSeoMeta({
  title: 'Integrations',
})

const light = usePointerLight()
</script>

<template>
  <PageSection
    title="Account"
    description="Connect Shelve to the other tools you use."
  >
    <template #tabs>
      <NavigationTabs where="user" />
    </template>

    <div class="panel grid gap-px overflow-hidden sm:grid-cols-2 lg:grid-cols-3" @pointermove="light">
      <button
        v-for="integration in integrations"
        :key="integration.name"
        type="button"
        class="flex min-h-28 flex-col justify-between gap-5 p-(--app-gutter) text-left outline-inverted/40 focus-visible:outline-2 focus-visible:-outline-offset-2"
        :class="integration.status === 'soon' ? 'cursor-default shadow-[0_0_0_1px_var(--ui-border)] text-muted *:opacity-60' : 'slot cursor-pointer'"
        @click="openIntegrationModal(integration)"
      >
        <span class="flex w-full items-center gap-3">
          <span class="lit flex size-9 shrink-0 items-center justify-center rounded-md">
            <UIcon :name="integration.icon" class="size-4 text-highlighted" />
          </span>
          <span class="flex-1 text-sm font-medium text-highlighted">{{ integration.name }}</span>
          <UBadge v-bind="getStatusBadge(integration)" />
        </span>
        <span class="text-sm text-muted">{{ integration.description }}</span>
      </button>
    </div>
  </PageSection>
</template>
