<script setup lang="ts">
import { IntegrationModal } from '#components'

const route = useRoute()

const github = {
  name: 'GitHub',
  description: 'Connect the repositories you choose to Shelve.',
  icon: 'simple-icons:github',
}

const abilities = [
  { icon: 'lucide:send', label: 'Send the variables you pick to a repository\'s Actions secrets' },
  { icon: 'lucide:git-fork', label: 'Create a project from one of your repositories' },
]

const upcoming = [
  {
    name: 'Vercel',
    description: 'Sync environment variables with Vercel projects',
    icon: 'simple-icons:vercel',
  },
  {
    name: 'OpenAI',
    description: 'Store your OpenAI API keys for automated actions',
    icon: 'simple-icons:openai',
  }
]

const { data: githubApps, refresh: refreshGithub } = await useFetch('/api/github/apps', {
  method: 'GET'
})

const { on: onIntegrationEvent } = useIntegrationEvents()

const isGithubConnected = computed(() => !!githubApps.value?.length)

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

function openGithub() {
  const modal = overlay.create(IntegrationModal)

  modal.open({
    integration: github,
    onConnected() {
      // Events are now handled globally via useIntegrationEvents
    },
  })
}

useSeoMeta({
  title: 'Integrations',
})
</script>

<template>
  <PageSection
    title="Account"
    description="Connect Shelve to the other tools you use."
  >
    <template #tabs>
      <NavigationTabs where="user" />
    </template>

    <div class="grid gap-4 pt-6 md:grid-cols-2">
      <section class="slab grid overflow-hidden md:col-span-2 md:grid-cols-2">
        <div class="flex flex-col items-start p-6">
          <div class="flex items-center gap-2.5">
            <h2 class="text-base/5 font-medium text-highlighted">
              {{ github.name }}
            </h2>
            <UBadge v-if="isGithubConnected" color="success" variant="subtle" label="Connected" />
          </div>
          <p class="mt-1.5 text-sm text-pretty text-muted">
            {{ github.description }}
          </p>
          <ul class="mt-5 mb-7 space-y-2.5 text-sm">
            <li v-for="{ icon, label } in abilities" :key="label" class="flex gap-2.5">
              <UIcon :name="icon" class="mt-0.5 size-4 shrink-0 text-muted" />
              {{ label }}
            </li>
          </ul>
          <UButton
            class="mt-auto"
            :variant="isGithubConnected ? 'outline' : 'solid'"
            :label="isGithubConnected ? 'Manage' : 'Connect GitHub'"
            @click="openGithub"
          />
        </div>
        <IntegrationWires :icon="github.icon" :connected="isGithubConnected" class="border-default max-md:border-t md:border-l" />
      </section>

      <section v-for="{ name, description, icon } in upcoming" :key="name" class="slab flex items-center gap-4 p-5 text-sm">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-elevated ring ring-default">
          <UIcon :name="icon" class="size-4.5 text-toned" />
        </span>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium text-highlighted">
            {{ name }}
          </h2>
          <p class="text-pretty text-muted">
            {{ description }}
          </p>
        </div>
        <UBadge variant="subtle" label="Soon" />
      </section>
    </div>
  </PageSection>
</template>
