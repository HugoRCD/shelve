<script setup lang="ts">
import { Toaster } from 'vue-sonner'
import 'vue-sonner/style.css'

const colorMode = useColorMode()
const reduceMotion = useCookie<boolean>('reduceMotion', {
  watch: true,
})
</script>

<template>
  <Html lang="en" :data-reduce-motion="reduceMotion ? 'reduce' : undefined">
    <Body class="overscroll-y-none selection:bg-primary relative overflow-x-hidden selection:text-inverted">
      <ShelveMeta title="Application" />
      <UApp :tooltip="{ delayDuration: 200 }">
        <NuxtLoadingIndicator color="var(--ui-text-highlighted)" :height="2" />
        <Suspense>
          <NuxtLayout>
            <NuxtPage />
          </NuxtLayout>
          <template #fallback>
            <div class="flex h-dvh items-center justify-center">
              <Logo :text="false" size="size-8" />
            </div>
          </template>
        </Suspense>
        <Toaster close-button position="top-center" :theme="colorMode.value === 'light' ? 'light' : 'dark'" />
      </UApp>
    </Body>
  </Html>
</template>
