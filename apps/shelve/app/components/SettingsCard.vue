<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()

defineSlots<{
  default:() => unknown
  footer?: () => unknown
}>()
</script>

<template>
  <section class="panel">
    <div class="grid md:grid-cols-[2fr_3fr]">
      <div class="px-[max(1rem,var(--app-gutter))] pt-5 md:pb-6">
        <h2 class="text-sm font-medium text-highlighted">
          {{ title }}
        </h2>
        <p v-if="description" class="mt-1 max-w-sm text-sm text-pretty text-muted">
          {{ description }}
        </p>
      </div>
      <div class="flex min-w-0 flex-col gap-4 px-[max(1rem,var(--app-gutter))] pt-5 pb-6">
        <slot />
        <div v-if="$slots.footer" class="flex items-center justify-end gap-2">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </section>
</template>
