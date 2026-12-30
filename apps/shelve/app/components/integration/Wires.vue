<script setup lang="ts">
defineProps<{
  icon: string
  connected: boolean
}>()

const wires = [
  { name: 'DATABASE_URL', y: 40 },
  { name: 'STRIPE_SECRET_KEY', y: 100 },
  { name: 'SENTRY_DSN', y: 160 },
]
</script>

<template>
  <!-- Variables on their way from Shelve to the other tool. The wires are solid once it is connected. -->
  <div aria-hidden="true" class="flex items-center justify-center overflow-hidden bg-(--app-canvas) sm:py-8">
    <div class="relative h-50 w-110 shrink-0 max-sm:-mx-14 max-sm:scale-75">
      <svg viewBox="0 0 440 200" fill="none" class="absolute inset-0 text-(--ui-text-dimmed)">
        <path
          v-for="{ name, y } in wires"
          :key="name"
          :d="`M64 100 C120 100 100 ${y} 160 ${y} H280 C340 ${y} 320 100 376 100`"
          stroke="currentColor"
          :stroke-dasharray="connected ? undefined : '3 5'"
        />
      </svg>
      <span class="lit absolute top-17 left-0 flex size-16 items-center justify-center rounded-xl shadow-md">
        <Logo :text="false" size="size-8" />
      </span>
      <span class="lit absolute top-17 right-0 flex size-16 items-center justify-center rounded-xl shadow-md">
        <UIcon :name="icon" class="size-8 text-highlighted" />
      </span>
      <span
        v-for="{ name, y } in wires"
        :key="name"
        class="absolute left-1/2 -translate-1/2 rounded-md bg-default px-2.5 py-1 font-mono text-xs text-toned ring ring-default"
        :style="{ top: `${y}px` }"
      >
        {{ name }}
      </span>
    </div>
  </div>
</template>
