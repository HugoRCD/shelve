<script setup lang="ts">
defineProps<{
  title: string
  /** Room for two columns. */
  wide?: boolean
}>()
</script>

<template>
  <div class="my-auto flex w-full flex-col items-center px-4 py-16">
    <div aria-hidden="true" class="pointer-events-none absolute -top-40 left-1/2 -z-10 h-80 w-160 max-w-full -translate-x-1/2 rounded-full bg-inverted/10 blur-[120px] not-dark:hidden" />
    <header class="flex max-w-md flex-col items-center text-center">
      <Logo :text="false" size="size-9" />
      <h1 class="mt-5 text-2xl/8 font-medium tracking-tight text-highlighted italic text-balance">
        {{ title }}
      </h1>
      <p class="mt-1.5 text-sm text-pretty text-muted">
        <slot name="description" />
      </p>
      <slot name="header" />
    </header>

    <div class="relative mt-8 w-full" :class="wide ? 'max-w-4xl' : 'max-w-md'">
      <div aria-hidden="true" class="pointer-events-none">
        <span class="guide-x -top-px" />
        <span class="guide-x -bottom-px" />
        <span class="guide-y -left-px" />
        <span class="guide-y -right-px" />
        <span class="cross absolute -top-px -left-px z-10 size-px" />
        <span class="cross absolute -top-px -right-px z-10 size-px" />
        <span class="cross absolute -bottom-px -left-px z-10 size-px" />
        <span class="cross absolute -right-px -bottom-px z-10 size-px" />
      </div>
      <div class="bg-default shadow-(--app-shadow-card)">
        <slot />
      </div>
    </div>
    <slot name="footer" />
  </div>
</template>

<style scoped>
@reference '../../assets/css/index.css';

.guide-x {
  @apply absolute -inset-x-[50vw] h-px bg-(--ui-border-accented);
  mask-image: linear-gradient(to right, transparent, black 30%, black 70%, transparent);
}

.guide-y {
  @apply absolute -inset-y-48 w-px bg-(--ui-border-accented);
  mask-image: linear-gradient(to bottom, transparent, black 12rem, black calc(100% - 12rem), transparent);
}
</style>
