<script setup lang="ts">
const { stats, isLoading } = useStats()

const filteredStats = computed(() => {
  if (!stats.value) return []
  const { savedTime, ...rest } = stats.value
  return Object.values(rest)
})
</script>

<template>
  <dl v-if="!isLoading" class="panel grid grid-cols-2 gap-x-6 gap-y-4 px-(--app-gutter) py-5 sm:grid-cols-3 lg:grid-cols-6">
    <div v-for="{ label, value } in filteredStats" :key="label" class="flex flex-col-reverse">
      <dt class="text-xs text-muted">
        {{ capitalize(label) }}
      </dt>
      <dd class="text-lg/7 font-medium tracking-tight text-highlighted tabular-nums">
        {{ value }}
      </dd>
    </div>
  </dl>
  <USkeleton v-else class="panel h-22 rounded-none" />
</template>
