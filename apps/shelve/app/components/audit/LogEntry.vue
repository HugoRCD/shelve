<script setup lang="ts">
import type { AuditLogEntry } from '@types'

defineProps<{
  entry: AuditLogEntry
}>()

const emit = defineEmits<{
  select: []
}>()

function onSelect() {
  emit('select')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    onSelect()
  }
}
</script>

<template>
  <div
    role="button"
    tabindex="0"
    class="flex w-full cursor-pointer items-center gap-3 px-[max(1rem,var(--app-gutter))] py-3 text-left text-sm outline-inverted/40 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2"
    @click="onSelect"
    @keydown="onKeydown"
  >
    <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-elevated ring ring-default">
      <UIcon :name="entry.actionIcon" class="size-3.5" :class="entry.actionColor" />
    </span>
    <div class="flex min-w-0 flex-1 gap-x-3 max-md:flex-col">
      <span class="flex shrink-0 items-center gap-2 font-medium text-highlighted md:w-40">
        <UAvatar
          v-if="entry.actor.type === 'user' && entry.actor.avatarUrl"
          :src="entry.actor.avatarUrl"
          :alt="entry.actor.label"
          size="3xs"
        />
        <UIcon v-else-if="entry.actor.type === 'token'" name="lucide:key-round" class="size-4 shrink-0 text-muted" />
        <span class="truncate">{{ entry.actor.label }}</span>
      </span>
      <span class="truncate" :title="entry.summary">{{ entry.summary }}</span>
    </div>
    <span v-if="entry.client.raw" class="flex w-32 shrink-0 items-center gap-1.5 text-xs text-dimmed max-lg:hidden">
      <UIcon :name="entry.client.icon" class="size-3.5 shrink-0" />
      <span class="truncate">{{ entry.client.label }}</span>
    </span>
    <RelativeTime :date="entry.createdAt" label="When" class="shrink-0 text-xs! text-dimmed! md:w-20 md:text-right" />
  </div>
</template>
