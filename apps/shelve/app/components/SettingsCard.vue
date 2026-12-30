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
  <section class="slab mt-6 overflow-hidden">
    <div class="grid gap-x-8 gap-y-5 p-5 sm:p-6 md:grid-cols-[2fr_3fr]">
      <div>
        <h2 class="text-sm font-medium text-highlighted">
          {{ title }}
        </h2>
        <p v-if="description" class="mt-1 max-w-sm text-sm text-pretty text-muted">
          {{ description }}
        </p>
      </div>
      <div class="flex min-w-0 flex-col gap-4">
        <slot />
      </div>
    </div>
    <div v-if="$slots.footer" class="flex items-center justify-end gap-2 border-t border-default px-5 py-3 sm:px-6">
      <slot name="footer" />
    </div>
  </section>
</template>
