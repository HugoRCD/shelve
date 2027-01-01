<script setup lang="ts">
import type { Team } from '@types'
import { TeamRole } from '@types'

export type AgentRequest = {
  name: string
  identity: string | null
  team: string
  project: string
  environment: string
  choices: number[]
}

const props = defineProps<{ request: AgentRequest; hostname?: string; userCode: string; sameNetwork: boolean }>()
const emits = defineEmits<{ allowed: []; denied: [] }>()

const { user } = useAuth()

const always = ref(false)
const pending = ref<number | 'deny'>()

type Audience = 'project' | 'team' | 'you'
type Fill = { value: string } | { fromProjectId: number; projectName: string } | { from: 'team' | 'you' }

const audiences: Record<Audience, { short: string; label: string; icon: string }> = {
  project: { short: 'Project', label: 'Everyone on this project', icon: 'lucide:folder' },
  team: { short: 'Team', label: 'The team, to use in other projects too', icon: 'lucide:users' },
  you: { short: 'Only me', label: 'Only me, in all my projects', icon: 'lucide:user' },
}

const { data: needs, refresh: refreshNeeds } = useFetch('/api/auth/device/secrets', { query: { user_code: props.userCode } })
const missing = computed(() => !needs.value?.canApprove ? [] : needs.value.secrets.filter(({ exists }) => !exists))
const existing = computed(() => needs.value?.secrets.filter(({ exists }) => exists).map(({ key }) => key) ?? [])

// Nothing is picked for the approver: reusing a value hands the agent another project's secret.
const fills = ref<Record<string, Fill>>({})
const typed = (key: string) => {
  const fill = fills.value[key]
  return fill && 'value' in fill ? fill.value : ''
}
const reused = (key: string) => {
  const fill = fills.value[key]
  if (!fill || 'value' in fill) return
  if ('from' in fill) return fill.from === 'you' ? 'Your own' : 'From the team'
  return `From ${fill.projectName}`
}
// Who can use a typed value.
const audience = ref<Record<string, Audience>>({})
const audienceOf = (key: string) => audience.value[key] ?? 'project'
const audienceItems = (key: string) => (Object.keys(audiences) as Audience[])
  .filter(name => name !== 'you' || needs.value?.personal)
  .map(name => ({
    label: audiences[name].label,
    icon: audiences[name].icon,
    type: 'checkbox' as const,
    checked: audienceOf(key) === name,
    onSelect: () => {
      audience.value[key] = name
    },
  }))
type Source = NonNullable<typeof needs.value>['secrets'][number]['sources'][number]
const sourceItems = (key: string, sources: Source[]) => sources.map(source => 'from' in source
  ? {
    label: source.from === 'you' ? 'My own secret' : 'The team\'s secret',
    icon: audiences[source.from].icon,
    onSelect: () => {
      fills.value[key] = { from: source.from }
    },
  }
  : {
    label: `Copy from ${source.projectName}`,
    icon: 'lucide:copy',
    onSelect: () => {
      fills.value[key] = { fromProjectId: source.projectId, projectName: source.projectName }
    },
  })
const secrets = computed(() => missing.value.flatMap(({ key }) => {
  const fill = fills.value[key]
  if (!fill) return []
  if ('fromProjectId' in fill) return [{ key, fromProjectId: fill.fromProjectId }]
  if ('from' in fill) return [{ key, from: fill.from }]
  return fill.value.trim() ? [{ key, value: fill.value, for: audienceOf(key) }] : []
}))
const usesOwn = computed(() => !!needs.value?.kept.length
  || secrets.value.some(secret => ('from' in secret && secret.from === 'you') || ('for' in secret && secret.for === 'you')))

const { data: teams, status } = useFetch<Team[]>('/api/teams')
const team = computed(() => teams.value?.find(({ slug }) => slug === props.request.team))
const canTrust = computed(() => {
  const role = team.value?.members?.find(({ userId }) => userId === user.value?.id)?.role
  return !!props.request.identity && !needs.value?.trusted && (role === TeamRole.OWNER || role === TeamRole.ADMIN)
})

const details = computed(() => [
  { label: 'Team', value: team.value?.name ?? props.request.team },
  { label: 'Project', value: props.request.project },
  { label: 'Environment', value: props.request.environment },
])

async function allow(number: number) {
  pending.value = number
  try {
    await $fetch('/api/auth/device/allow', { method: 'POST', body: {
      user_code: props.userCode,
      number,
      always: canTrust.value && always.value,
      secrets: secrets.value,
    } })
    emits('allowed')
  } catch (error: any) {
    toast.error(error.data?.statusMessage || 'Could not allow the agent')
    // A wrong number refuses the request. Any other failure can be retried.
    if (error.data?.data?.refused) emits('denied')
    else await refreshNeeds()
  }
  pending.value = undefined
}

async function deny() {
  pending.value = 'deny'
  try {
    await $fetch('/api/auth/device/deny', { method: 'POST', body: { user_code: props.userCode } })
    emits('denied')
  } catch (error: any) {
    toast.error(error.data?.statusMessage || 'Could not refuse the request')
  }
  pending.value = undefined
}
</script>

<template>
  <div class="w-full text-left" :class="{ 'grid divide-y divide-default md:grid-cols-2 md:divide-x md:divide-y-0': !missing.length }">
    <section
      class="min-w-0 gap-6 p-6 sm:px-8"
      :class="missing.length ? 'grid border-b border-default md:grid-cols-2 md:gap-16' : 'flex flex-col sm:py-8'"
    >
      <div class="min-w-0 space-y-1">
        <h2 class="text-sm text-muted">
          Agent
        </h2>
        <p class="break-words text-base font-medium text-highlighted">
          {{ request.name }}
        </p>
        <p v-if="request.identity" class="text-sm text-muted">
          Verified by its platform
          <span class="mt-1 block break-all font-mono text-xs">{{ request.identity }}</span>
        </p>
        <p v-else class="break-words text-sm text-muted">
          {{ hostname ? `Not verified, on ${hostname}` : 'Not verified' }}
        </p>
      </div>

      <dl class="min-w-0 space-y-2 text-sm">
        <div v-for="{ label, value } in details" :key="label" class="flex justify-between gap-4">
          <dt class="text-muted">
            {{ label }}
          </dt>
          <dd class="min-w-0 truncate font-medium" :title="value">
            {{ value }}
          </dd>
        </div>
      </dl>
    </section>

    <div :class="missing.length ? 'grid divide-y divide-default md:grid-cols-2 md:divide-x md:divide-y-0' : 'contents'">
      <section v-if="missing.length" class="min-w-0 space-y-3 p-6 sm:px-8">
        <div class="space-y-1">
          <h2 class="text-sm font-medium text-highlighted">
            {{ missing.length === 1 ? '1 secret is missing' : `${missing.length} secrets are missing` }}
          </h2>
          <p class="text-sm text-muted">
            <template v-if="needs?.writable && missing.length === 1">
              Add it if the app needs it, and pick who can use it. It never goes through your chat.
            </template>
            <template v-else-if="needs?.writable">
              Add the ones the app needs, and pick who can use each. They never go through your chat.
            </template>
            <template v-else>
              This project protects {{ request.environment }}, so nothing can be added here.
            </template>
          </p>
        </div>
        <!-- The padding keeps focus rings from being cut off by the scroll area. -->
        <ul class="-mx-1 max-h-68 space-y-3 overflow-y-auto p-1">
          <li v-for="{ key, sources } in missing" :key class="space-y-1">
            <label :for="`secret-${key}`" class="block break-all font-mono text-xs">{{ key }}</label>
            <div v-if="needs?.writable" class="flex gap-2">
              <UButton
                v-if="reused(key)"
                :id="`secret-${key}`"
                block
                variant="soft"
                color="neutral"
                class="min-w-0 justify-between"
                trailing-icon="lucide:x"
                :label="reused(key)"
                :aria-label="`${key}: ${reused(key)}. Remove`"
                :disabled="pending !== undefined"
                @click="delete fills[key]"
              />
              <template v-else>
                <UInput
                  :id="`secret-${key}`"
                  type="password"
                  autocomplete="off"
                  placeholder="Value"
                  class="min-w-0 flex-1"
                  :model-value="typed(key)"
                  :disabled="pending !== undefined"
                  @update:model-value="fills[key] = { value: String($event) }"
                />
                <UDropdownMenu :items="audienceItems(key)" :content="{ align: 'end' }">
                  <UButton
                    variant="outline"
                    color="neutral"
                    class="shrink-0"
                    trailing-icon="lucide:chevron-down"
                    :label="audiences[audienceOf(key)].short"
                    :aria-label="`Who can use ${key}: ${audiences[audienceOf(key)].short}`"
                    :disabled="pending !== undefined"
                  />
                </UDropdownMenu>
                <UDropdownMenu
                  v-if="sources.length"
                  :items="sourceItems(key, sources)"
                  :content="{ align: 'end' }"
                  :ui="{ content: 'max-h-60 max-w-64' }"
                >
                  <UButton
                    variant="outline"
                    color="neutral"
                    class="shrink-0"
                    trailing-icon="lucide:chevron-down"
                    label="Reuse"
                    :aria-label="`Reuse a value for ${key}`"
                    :disabled="pending !== undefined"
                  />
                </UDropdownMenu>
              </template>
            </div>
          </li>
        </ul>
        <p v-if="existing.length" class="truncate text-sm text-muted" :title="existing.join(', ')">
          Already in Shelve: {{ existing.join(', ') }}
        </p>
      </section>

      <section class="flex min-w-0 flex-col justify-between gap-6 p-6 sm:px-8" :class="{ 'sm:py-8': !missing.length }">
        <p v-if="status === 'success' && !team" class="text-sm text-muted">
          You're not a member of this team, so you can't let the agent in. Send the link to someone who is.
        </p>
        <p v-else-if="needs && !needs.canApprove" class="text-sm text-muted">
          This environment is marked as production, so only a team admin can let the agent in. Send them the link and the number.
        </p>
        <div v-else class="space-y-3">
          <div class="space-y-1">
            <h2 class="text-sm font-medium text-highlighted">
              Which number does your agent show?
            </h2>
            <p class="text-sm text-muted">
              Picking it {{ missing.length && needs?.writable ? 'saves the values you added and ' : '' }}lets the agent read this environment for 24 hours. {{ needs?.production ? 'If a teammate sent you the number, check that it\'s their agent.' : 'If someone else sent you the number, refuse.' }}
            </p>
            <p v-if="!sameNetwork" class="mt-3 flex gap-2 rounded-md bg-muted px-3 py-2.5 text-sm text-toned ring ring-inset ring-default">
              <UIcon name="lucide:triangle-alert" class="mt-0.5 size-4 shrink-0 text-warning" />
              <span>This request comes from another network. That's normal for an agent in the cloud, but not for one on this computer.</span>
            </p>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <UButton
              v-for="number in request.choices"
              :key="number"
              block
              size="xl"
              variant="outline"
              color="neutral"
              class="h-12 text-lg tabular-nums"
              :label="String(number)"
              :loading="pending === number"
              :disabled="pending !== undefined"
              @click="allow(number)"
            />
          </div>
          <UCheckbox
            v-if="canTrust"
            v-model="always"
            label="Don't ask again for this agent"
            :description="`Every agent with this identity can read these secrets until you remove it in Team → Agents.${usesOwn ? ' Your own secrets stay limited to these 24 hours.' : ''}`"
          />
          <p v-if="needs?.kept.length" class="truncate text-sm text-muted" :title="needs.kept.join(', ')">
            Still uses your own: {{ needs.kept.join(', ') }}
          </p>
        </div>
        <UButton
          block
          variant="ghost"
          color="neutral"
          class="text-muted"
          label="Refuse"
          :loading="pending === 'deny'"
          :disabled="pending !== undefined"
          @click="deny"
        />
      </section>
    </div>
  </div>
</template>
