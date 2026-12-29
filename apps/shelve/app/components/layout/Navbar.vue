<script setup lang="ts">
import { Motion, LayoutGroup } from 'motion-v'
import { Role } from '@types'
import CommandPalette from '~/components/CommandPalette.vue'

const route = useRoute()
const { user } = useAuth()
const defaultTeamSlug = useCookie<string>('defaultTeamSlug', { watch: true })

// Profile and settings are in the account menu.
const groups = computed(() => [
  getNavigation('team', (route.params.teamSlug as string) || defaultTeamSlug.value),
  getNavigation('user').filter(({ to }) => !['/user/profile', '/user/settings'].includes(to)),
  user.value?.role === Role.ADMIN ? getNavigation('admin') : [],
].filter(group => group.length))

// The longest match, so `/acme/team/secrets` belongs to Team and not to `/acme`.
const current = computed(() => groups.value.flat()
  .filter(({ to }) => route.path === to || route.path.startsWith(`${to}/`))
  .sort((a, b) => b.to.length - a.to.length)[0])

const isSearchActive = ref(false)
const searchQuery = ref('')
const selectedTeamIndex = ref(0)
const loading = useNavbarLoading()

const toggleSearch = () => {
  isSearchActive.value = !isSearchActive.value
  selectedTeamIndex.value = 0

  if (!isSearchActive.value) {
    searchQuery.value = ''
  } else {
    setTimeout(() => {
      document.getElementById('search-input')?.focus()
    }, 100)
  }
}

defineShortcuts({
  meta_f: {
    usingInput: true,
    handler: () => toggleSearch()
  },
  meta_k: {
    usingInput: true,
    handler: () => toggleSearch()
  },
  arrowdown: {
    usingInput: true,
    handler: () => {
      if (isSearchActive.value) {
        selectedTeamIndex.value++
      }
    }
  },
  arrowup: {
    usingInput: true,
    handler: () => {
      if (selectedTeamIndex.value > 0) {
        selectedTeamIndex.value--
      } else {
        selectedTeamIndex.value = -1
      }
    }
  },
  enter: {
    usingInput: true,
    handler: () => {}
  }
})
</script>

<template>
  <div class="fixed bottom-5 left-1/2 z-50 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5">
    <LayoutGroup>
      <UTooltip :text="isSearchActive ? 'Close search' : 'Search'" :kbds="['meta', 'K']" :content="{ side: 'top' }">
        <button
          type="button"
          class="lit flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted shadow-(--app-shadow-overlay) outline-inverted/40 transition hover:scale-105 hover:text-highlighted focus-visible:outline-2 active:scale-95"
          :aria-label="isSearchActive ? 'Close search' : 'Search'"
          @click="toggleSearch"
        >
          <UIcon :name="isSearchActive ? 'lucide:x' : 'lucide:search'" class="size-4.5" />
        </button>
      </UTooltip>

      <Motion
        :layout="true"
        :style="{ borderRadius: '9999px' }"
        :transition="{ type: 'spring', stiffness: 400, damping: 36 }"
        class="lit no-scrollbar flex h-12 min-w-0 items-center overflow-x-auto px-1.5 shadow-(--app-shadow-overlay)"
      >
        <label v-if="isSearchActive" class="flex h-9 w-72 items-center gap-2 px-3 sm:w-96">
          <input
            id="search-input"
            v-model="searchQuery"
            autocomplete="off"
            type="text"
            placeholder="Search teams, projects and pages…"
            aria-label="Search teams, projects and pages"
            class="size-full bg-transparent text-sm text-highlighted outline-none placeholder:text-dimmed"
          >
          <UIcon v-if="loading" name="lucide:loader-circle" class="size-4 shrink-0 animate-spin text-muted" />
        </label>

        <nav v-else aria-label="Main" class="flex items-center gap-0.5">
          <template v-for="(group, index) in groups" :key="index">
            <span v-if="index" aria-hidden="true" class="mx-0.5 h-4 w-px sm:mx-1.5 shrink-0 -skew-x-[40deg] bg-(--ui-border-accented)" />
            <UTooltip
              v-for="{ name, to, icon } in group"
              :key="to"
              :text="name"
              :disabled="to === current?.to"
              :content="{ side: 'top' }"
            >
              <NuxtLink :to class="dock-item" :aria-label="name" :aria-current="to === current?.to ? 'page' : undefined">
                <Motion
                  v-if="to === current?.to"
                  layout-id="dock-active"
                  :transition="{ type: 'spring', stiffness: 400, damping: 36 }"
                  :style="{ borderRadius: '9999px' }"
                  class="lit absolute inset-0 shadow-md"
                />
                <UIcon :name="icon" class="relative size-4.5 shrink-0" />
                <span v-if="to === current?.to" class="relative text-sm font-medium whitespace-nowrap max-sm:hidden">{{ name }}</span>
              </NuxtLink>
            </UTooltip>
          </template>
        </nav>
      </Motion>
    </LayoutGroup>

    <CommandPalette v-if="isSearchActive" v-model="isSearchActive" v-model:search="searchQuery" v-model:selected-index="selectedTeamIndex" />
  </div>
</template>

<style scoped>
@reference '../../assets/css/index.css';

.dock-item {
  @apply relative flex h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-1.75 text-muted sm:h-9 sm:min-w-9 sm:px-2.25;
  @apply outline-inverted/40 transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2;
  @apply not-aria-[current=page]:hover:bg-inverted/7 sm:aria-[current=page]:px-3.5 aria-[current=page]:text-highlighted;
}
</style>
