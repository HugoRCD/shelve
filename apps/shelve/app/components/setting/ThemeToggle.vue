<script setup lang="ts">
defineProps({
  size: {
    type: String,
    default: 'size-4'
  }
})

const colorMode = useColorMode()
const switchTheme = () => {
  colorMode.value = colorMode.value === 'dark' ? 'light' : 'dark'
  colorMode.preference = colorMode.value
}
</script>

<template>
  <ClientOnly>
    <UButton
      variant="ghost"
      square
      aria-label="Theme"
      @click="switchTheme"
    >
      <UIcon v-if="$colorMode.value === 'light'" name="lucide:moon" :class="size" />
      <UIcon v-else name="lucide:sun" :class="size" />
    </UButton>
    <template #fallback>
      <div :class="size" />
    </template>
  </ClientOnly>
</template>
