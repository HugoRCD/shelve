<script setup lang="ts">
import { Role } from '@types'
import CommandPalette from '~/components/CommandPalette.vue'

// The page being opened: `useRoute()` waits until it has its data, and the pill should answer the click.
const { currentRoute: route } = useRouter()
const { user } = useAuth()
const defaultTeamSlug = useCookie<string>('defaultTeamSlug', { watch: true })

// Profile and settings are in the account menu.
const groups = computed(() => [
  getNavigation('team', (route.value.params.teamSlug as string) || defaultTeamSlug.value),
  getNavigation('user').filter(({ to }) => !['/user/profile', '/user/settings'].includes(to)),
  user.value?.role === Role.ADMIN ? getNavigation('admin') : [],
].filter(group => group.length))

// The longest match, so `/acme/team/secrets` belongs to Team and not to `/acme`.
const current = computed(() => groups.value.flat()
  .filter(({ to }) => route.value.path === to || route.value.path.startsWith(`${to}/`))
  .sort((a, b) => b.to.length - a.to.length)[0])

// The pill slides to where the current page's item ends up. The items' `dock-grow` parts open and close over the same time
// and curve, so its final place is the item's place now, minus the parts that are closing before it.
const nav = useTemplateRef('nav')
const pill = ref<{ left: string; width: string }>()
async function placePill() {
  await nextTick()
  const item = nav.value?.querySelector<HTMLElement>('[aria-current=page]')
  if (!item) return
  const parts = [...nav.value!.querySelectorAll<HTMLElement>('.dock-grow')]
  const own = parts.filter(part => item.contains(part))
  const width = (elements: HTMLElement[]) => elements.reduce((sum, { offsetWidth }) => sum + offsetWidth, 0)
  const opened = own.reduce((sum, part) => sum + part.firstElementChild!.scrollWidth, 0)
  pill.value = {
    left: `${item.offsetLeft - width(parts.slice(0, parts.indexOf(own[0]!)))}px`,
    width: `${item.offsetWidth - width(own) + opened}px`
  }
}
watch(current, placePill, { flush: 'post' })
// Also when the font loads or the screen gets wide enough for labels.
useResizeObserver(nav, placePill)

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
    <UTooltip :text="isSearchActive ? 'Close search' : 'Search'" :kbds="['meta', 'K']" :content="{ side: 'top' }">
      <button
        type="button"
        class="lit flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted shadow-(--app-shadow-overlay) outline-inverted/40 transition-colors hover:text-highlighted focus-visible:outline-2"
        :aria-label="isSearchActive ? 'Close search' : 'Search'"
        @click="toggleSearch"
      >
        <UIcon :name="isSearchActive ? 'lucide:x' : 'lucide:search'" class="size-4.5" />
      </button>
    </UTooltip>

    <div class="lit no-scrollbar flex h-12 min-w-0 items-center overflow-x-auto rounded-full px-1.5 shadow-(--app-shadow-overlay)">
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

      <nav v-else ref="nav" aria-label="Main" class="relative flex items-center gap-0.5">
        <span v-if="pill" aria-hidden="true" class="dock-pill" :class="{ 'opacity-0': !current }" :style="pill" />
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
              <span class="dock-grow"><span class="min-w-0 overflow-hidden"><span class="block w-1.25" /></span></span>
              <UIcon :name="icon" class="size-4.5 shrink-0" />
              <span class="dock-grow"><span class="min-w-0 overflow-hidden"><span class="pr-1.25 pl-2">{{ name }}</span></span></span>
            </NuxtLink>
          </UTooltip>
        </template>
      </nav>
    </div>

    <CommandPalette v-if="isSearchActive" v-model="isSearchActive" v-model:search="searchQuery" v-model:selected-index="selectedTeamIndex" />
  </div>
</template>

<style scoped>
@reference '../../assets/css/index.css';

.dock-item {
  @apply relative flex h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center rounded-full px-1.75 text-muted sm:h-9 sm:min-w-9 sm:px-2.25;
  @apply outline-inverted/40 transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2;
  @apply not-aria-[current=page]:hover:bg-inverted/7 aria-[current=page]:text-highlighted;
}

.dock-pill,
.dock-grow {
  transition-duration: 280ms;
  transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);
}

.dock-pill {
  @apply lit absolute inset-y-0 rounded-full shadow-md;
  transition-property: left, width, opacity;
}

.dock-grow {
  @apply grid text-sm font-medium whitespace-nowrap opacity-0 max-sm:hidden;
  grid-template-columns: 0fr;
  transition-property: grid-template-columns, opacity;
}

.dock-item[aria-current=page] .dock-grow {
  @apply opacity-100;
  grid-template-columns: 1fr;
}
</style>
