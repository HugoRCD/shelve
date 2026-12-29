<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { Motion } from 'motion-v'

type SectionProps = {
  title: string
  description?: string
  image?: string
  actions?: DropdownMenuItem[][]
}

defineProps<SectionProps>()

defineSlots<{
  /** Panels here touch the header. Anything else needs its own padding. */
  default?:() => unknown
  actions?: () => unknown
  /** At the bottom of the header, on its line: tabs. */
  tabs?: () => unknown
}>()

// On a phone the tabs scroll sideways, and the open one can start out of view.
const header = useTemplateRef('header')
onMounted(() => header.value?.querySelector('[role=tab][data-state=active]')?.scrollIntoView({ block: 'nearest', inline: 'center' }))
</script>

<template>
  <section class="flex flex-col">
    <header ref="header" class="panel relative z-1 border-t-0 px-(--app-gutter)">
      <FrameCrosses />
      <div class="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-5" :class="{ 'pb-2': $slots.tabs }">
        <Motion
          :key="title"
          :initial="{ opacity: 0, x: -8 }"
          :animate="{ opacity: 1, x: 0 }"
          :transition="{ duration: 0.25, ease: 'easeOut' }"
          class="flex min-w-0 flex-1 basis-72 items-center gap-3.5"
        >
          <NuxtImg v-if="image" :src="image" alt="" class="size-10 shrink-0 rounded-md object-cover ring ring-default" format="webp" />
          <div class="min-w-0">
            <h1 class="truncate text-xl/7 font-medium tracking-tight text-highlighted italic">
              {{ title }}
            </h1>
            <p v-if="description" class="mt-0.5 text-sm text-pretty text-muted">
              {{ description }}
            </p>
          </div>
        </Motion>
        <!-- The pages under the tabs send their actions here. -->
        <div id="page-actions" class="flex shrink-0 items-center gap-2">
          <slot name="actions" />
          <UDropdownMenu v-if="actions?.length" :items="actions" :content="{ align: 'end' }">
            <UButton variant="ghost" icon="lucide:ellipsis" aria-label="More actions" />
          </UDropdownMenu>
        </div>
      </div>
      <slot name="tabs" />
    </header>
    <slot />
  </section>
</template>
