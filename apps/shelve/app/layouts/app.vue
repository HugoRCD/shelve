<script setup lang="ts">
const route = useRoute()
const team = useTeam()

const teamSlug = computed(() => route.params.teamSlug as string | undefined)

</script>

<template>
  <div class="app-frame relative isolate flex min-h-dvh w-full flex-col">
    <header class="sticky top-0 z-40 border-b border-default bg-(--app-canvas)/80 backdrop-blur-md">
      <div class="relative mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 border-default px-(--app-gutter) xl:border-x">
        <FrameCrosses />
        <div class="flex min-w-0 items-center gap-3 text-sm">
          <NuxtLink to="/" aria-label="Shelve" class="shrink-0">
            <Logo :text="false" size="size-6" />
          </NuxtLink>
          <template v-if="teamSlug && team">
            <span aria-hidden="true" class="h-4 w-px shrink-0 -skew-x-[40deg] bg-(--ui-border-accented)" />
            <NuxtLink :to="`/${teamSlug}`" class="flex min-w-0 items-center gap-2 text-muted transition-colors hover:text-highlighted">
              <UAvatar :src="team.logo" :alt="team.name" size="2xs" class="rounded-sm" />
              <span class="truncate">{{ team.name }}</span>
            </NuxtLink>
          </template>
        </div>
        <UserDropdown />
      </div>
    </header>

    <!-- The bottom padding keeps the last row clear of the dock. -->
    <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col border-default bg-default/60 px-(--app-gutter) pb-32 xl:border-x">
      <slot />
    </main>

    <div aria-hidden="true" class="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-28 bg-linear-to-t from-(--app-canvas) to-transparent" />
    <LayoutNavbar />
  </div>
</template>
