<script setup lang="ts">
import { motion } from 'motion-v'
import type { ApiKeyScopes, Environment, Project, Team } from '@types'

type CliDeviceClientMeta = {
  hostname?: string
  platform?: string
  cliVersion?: string
}

definePageMeta({
  layout: 'auth',
})

const route = useRoute()
const { loggedIn, user, fetch: fetchSession } = useAuth()
const { title, auth: { isGithubEnabled, isGoogleEnabled, isEmailEnabled } } = useAppConfig()

const userCode = computed(() => {
  const raw = (route.query.user_code as string) || ''
  return raw.trim().toUpperCase().replace(/\s+/g, '')
})

const redirectPath = computed(() => route.fullPath)

const approving = ref(false)
const denying = ref(false)
const done = ref<'approved' | 'denied' | null>(null)

const { data: deviceStatus, status: fetchStatus, error, refresh } = await useFetch(
  () => `/api/auth/device?user_code=${encodeURIComponent(userCode.value)}`,
  {
    key: () => `cli-device-${userCode.value}`,
    immediate: !!userCode.value,
    watch: [userCode],
  },
)

const agent = computed(() => deviceStatus.value?.agent ?? null)
const clientMeta = computed<CliDeviceClientMeta>(() => deviceStatus.value?.clientMeta ?? {})

const deviceDetails = computed(() =>
  [clientMeta.value.platform, clientMeta.value.cliVersion && `CLI ${clientMeta.value.cliVersion}`]
    .filter(Boolean)
    .join(' · '),
)

// Off the CLI's network, the link alone isn't enough: the code must come from the terminal.
const sameNetwork = computed(() => !!deviceStatus.value?.sameNetwork)
const typedCode = ref('')
const typedUserCode = computed(() => {
  const raw = typedCode.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8)
  return raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
})
const codeConfirmed = computed(() => sameNetwork.value || typedUserCode.value === userCode.value)
const typedCodeError = computed(() =>
  typedUserCode.value.length === 9 && !codeConfirmed.value ? 'This code doesn\'t match the request.' : undefined,
)

const showRequest = computed(() =>
  !!userCode.value
  && !done.value
  && loggedIn.value
  && fetchStatus.value === 'success'
  && deviceStatus.value?.status === 'pending',
)
const isInvalid = computed(() =>
  !!userCode.value
  && fetchStatus.value === 'success'
  && deviceStatus.value
  && deviceStatus.value.status !== 'pending',
)

// No default: whoever approves decides whether this machine may change secrets.
const access = ref<'read' | 'write'>()
const accessItems = [
  { value: 'read', label: 'Read only', description: 'Run your app with its secrets, and pull them.' },
  { value: 'write', label: 'Read and write', description: 'Also push secrets and create projects.' },
]

// 0 stands for every team, project or environment.
const teamId = ref(0)
const projectId = ref(0)
const environmentId = ref(0)
const teams = ref<Team[]>([])
const projects = ref<Project[]>([])
const environments = ref<Environment[]>([])

const toItems = (list: { id: number; name: string }[]) =>
  [{ label: 'All', value: 0 }, ...list.map(({ id, name }) => ({ label: name, value: id }))]

watch(loggedIn, async (value) => {
  if (!value) return
  try {
    teams.value = await $fetch<Team[]>('/api/teams')
  } catch {
    toast.error('Failed to load teams')
  }
}, { immediate: true })

watch(teamId, async (id) => {
  projectId.value = 0
  environmentId.value = 0
  projects.value = []
  environments.value = []
  const team = teams.value.find(team => team.id === id)
  if (!team) return
  try {
    const [teamProjects, teamEnvironments] = await Promise.all([
      $fetch<Project[]>(`/api/teams/${team.slug}/projects`),
      $fetch<Environment[]>(`/api/teams/${team.slug}/environments`),
    ])
    // Another team may have been picked while this one loaded.
    if (teamId.value !== id) return
    projects.value = teamProjects
    environments.value = teamEnvironments
  } catch {
    toast.error(`Failed to load the projects of ${team.name}`)
  }
})

const scopes = computed<ApiKeyScopes>(() => ({
  permissions: access.value === 'write' ? ['read', 'write'] : ['read'],
  ...(teamId.value && { teamIds: [teamId.value] }),
  ...(projectId.value && { projectIds: [projectId.value] }),
  ...(environmentId.value && { environmentIds: [environmentId.value] }),
}))

async function approve() {
  if (!userCode.value || !codeConfirmed.value || !access.value) return
  approving.value = true
  try {
    await $fetch('/api/auth/device/approve', {
      method: 'POST',
      body: { user_code: userCode.value, scopes: scopes.value },
    })
    await fetchSession()
    done.value = 'approved'
    toast.success('CLI authorized. You can close this tab.')
  } catch (err: any) {
    toast.error(err.data?.statusMessage || err.data?.message || 'Authorization failed')
    await refresh()
  } finally {
    approving.value = false
  }
}

async function deny() {
  if (!userCode.value) return
  denying.value = true
  try {
    await $fetch('/api/auth/device/deny', {
      method: 'POST',
      body: { user_code: userCode.value },
    })
    done.value = 'denied'
    toast.info('CLI authorization denied.')
  } catch (err: any) {
    toast.error(err.data?.statusMessage || err.data?.message || 'Could not deny request')
  } finally {
    denying.value = false
  }
}

useSeoMeta({
  title: 'Authorize CLI',
  titleTemplate: '%s - Shelve',
})
</script>

<template>
  <div class="flex overflow-clip size-full flex-col items-center justify-center py-10">
    <div class="dark:bg-inverted rounded-full w-50 h-96 blur-[250px] absolute -top-40 select-none" />
    <div class="mx-auto w-full flex flex-col items-center justify-center gap-2 text-center">
      <Logo :text="false" size="size-10" />
      <div class="flex flex-col items-center gap-1">
        <h1 class="text-center text-3xl leading-9 main-gradient">
          {{ agent ? 'An agent asks for secrets' : 'Authorize Shelve CLI' }}
        </h1>
        <p class="text-muted italic max-w-md">
          <template v-if="done === 'approved'">
            {{ agent ? 'Tell your agent to continue. You can close this tab.' : 'You can close this tab and return to your terminal.' }}
          </template>
          <template v-else-if="done === 'denied'">
            {{ agent ? 'The agent gets nothing.' : 'The CLI login was cancelled.' }}
          </template>
          <template v-else-if="loggedIn">
            {{ agent ? 'Only allow an agent you know.' : 'Confirm access for the machine below.' }}
          </template>
          <template v-else>
            {{ agent ? 'Sign in to answer it.' : `Sign in to connect your terminal to ${title}.` }}
          </template>
        </p>
        <p
          v-if="userCode && !done && !agent && sameNetwork && !showRequest"
          class="mt-3 font-mono text-base sm:text-lg tracking-[0.35em] text-highlighted tabular-nums"
        >
          {{ userCode }}
        </p>
      </div>
    </div>

    <div class="relative mt-6">
      <CrossedDiv line>
        <motion.div
          class="flex flex-col items-center justify-center gap-4 overflow-hidden"
          :class="showRequest ? 'w-[calc(100vw-2rem)] max-w-4xl' : 'p-6 sm:p-10 min-w-xs sm:min-w-md max-w-lg'"
          style="will-change: transform"
          :initial="{ opacity: 0, y: 20 }"
          :animate="{ opacity: 1, y: 0 }"
        >
          <div v-if="!userCode" class="text-center space-y-3">
            <p class="text-muted text-sm">
              Missing authorization code. Run <code class="text-xs">shelve login</code> again from your terminal.
            </p>
          </div>

          <div v-else-if="done === 'approved'" class="text-center space-y-3">
            <UIcon name="heroicons:check-circle" class="size-12 text-success mx-auto" />
            <p class="font-medium">
              {{ agent ? 'Agent allowed' : 'CLI authorized' }}
            </p>
            <p class="text-muted text-sm">
              {{ agent ? 'It gets the secrets the next time it runs the command.' : 'Return to your terminal — login should complete automatically. You can close this tab.' }}
            </p>
          </div>

          <div v-else-if="done === 'denied'" class="text-center space-y-3">
            <p class="text-muted text-sm">
              {{ agent ? 'The request was refused.' : 'Authorization was denied. The CLI login was cancelled.' }}
            </p>
          </div>

          <div v-else-if="!loggedIn" class="flex flex-col gap-3 w-full">
            <AuthButton
              v-if="isGithubEnabled"
              icon="simple-icons:github"
              label="Sign in with GitHub"
              provider="github"
              :redirect-url="redirectPath"
            />
            <AuthButton
              v-if="isGoogleEnabled"
              icon="simple-icons:google"
              label="Sign in with Google"
              provider="google"
              :redirect-url="redirectPath"
            />
            <UButton
              v-if="isEmailEnabled"
              variant="outline"
              size="lg"
              icon="heroicons:envelope"
              class="rounded-none"
              block
              label="Continue with Email"
              :to="`/login?redirect=${encodeURIComponent(redirectPath)}`"
            />
          </div>

          <div v-else-if="fetchStatus === 'error'" class="text-center text-sm text-error">
            Could not load authorization request.
          </div>

          <div v-else-if="fetchStatus === 'pending'" class="text-center text-sm text-muted">
            Loading authorization request…
          </div>

          <div v-else-if="isInvalid" class="text-center space-y-2">
            <p class="text-muted text-sm">
              <template v-if="agent">
                This request is no longer valid. Ask your agent to run the command again.
              </template>
              <template v-else>
                This authorization request is no longer valid. Run <code class="text-xs">shelve login</code> again.
              </template>
            </p>
          </div>

          <AgentRequest
            v-else-if="showRequest && agent"
            :request="agent"
            :hostname="clientMeta.hostname"
            :user-code
            :same-network
            @allowed="done = 'approved'"
            @denied="done = 'denied'"
          />

          <div v-else-if="showRequest" class="w-full text-left">
            <div class="grid md:grid-cols-[2fr_3fr] divide-y md:divide-y-0 md:divide-x divide-default">
              <section class="min-w-0 space-y-6 p-6 sm:p-8">
                <div class="space-y-1">
                  <h2 class="text-sm font-medium">
                    Machine
                  </h2>
                  <p class="text-lg font-medium text-highlighted break-words">
                    {{ clientMeta.hostname || 'Unknown device' }}
                  </p>
                  <p v-if="deviceDetails" class="text-sm text-muted">
                    {{ deviceDetails }}
                  </p>
                </div>

                <div v-if="sameNetwork" class="space-y-1">
                  <p class="text-sm font-medium">
                    Code
                  </p>
                  <p class="font-mono text-lg tracking-widest text-highlighted tabular-nums">
                    {{ userCode }}
                  </p>
                  <p class="text-sm text-muted">
                    It must match the code in your terminal.
                  </p>
                </div>
                <UFormField
                  v-else
                  label="Code shown in your terminal"
                  help="Only enter a code from your own terminal."
                  :error="typedCodeError"
                >
                  <UInput
                    v-model="typedCode"
                    placeholder="XXXX-XXXX"
                    autocomplete="off"
                    autofocus
                    size="lg"
                    class="w-full font-mono"
                    @keydown.enter="approve"
                  />
                </UFormField>
              </section>

              <section class="min-w-0 space-y-6 p-6 sm:p-8">
                <URadioGroup
                  v-model="access"
                  legend="Access"
                  variant="card"
                  :items="accessItems"
                  :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2' }"
                />

                <div class="grid gap-3 sm:grid-cols-3">
                  <UFormField label="Team">
                    <USelectMenu v-model="teamId" value-key="value" :items="toItems(teams)" class="w-full" />
                  </UFormField>
                  <UFormField label="Project">
                    <USelectMenu v-model="projectId" value-key="value" :items="toItems(projects)" :disabled="!teamId" class="w-full" />
                  </UFormField>
                  <UFormField label="Environment">
                    <USelectMenu v-model="environmentId" value-key="value" :items="toItems(environments)" :disabled="!teamId" class="w-full" />
                  </UFormField>
                </div>
              </section>
            </div>

            <div class="flex flex-col gap-4 border-t border-default px-6 py-5 sm:px-8 md:flex-row md:items-center md:justify-between">
              <p class="text-sm text-muted text-balance">
                Creates an API key for {{ user?.email }}. It expires in 90 days, and you can revoke it anytime.
              </p>
              <div class="grid shrink-0 grid-cols-2 gap-3 md:flex">
                <UButton
                  block
                  size="lg"
                  variant="outline"
                  color="neutral"
                  class="rounded-none md:w-28"
                  label="Deny"
                  :loading="denying"
                  :disabled="approving"
                  @click="deny"
                />
                <UButton
                  block
                  size="lg"
                  class="rounded-none md:w-40"
                  label="Authorize CLI"
                  :loading="approving"
                  :disabled="denying || !codeConfirmed || !access"
                  @click="approve"
                />
              </div>
            </div>
          </div>
        </motion.div>
      </CrossedDiv>
    </div>
  </div>
</template>
