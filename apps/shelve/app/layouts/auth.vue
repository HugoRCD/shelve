<template>
  <div class="relative isolate flex min-h-dvh w-full flex-col overflow-clip">
    <div class="absolute top-4 right-4 z-10">
      <SettingThemeToggle />
    </div>
    <slot />
    <footer class="flex justify-center px-4 pb-6">
      <UButton
        variant="link"
        size="sm"
        icon="lucide:arrow-left"
        label="Back to shelve.cloud"
        to="https://shelve.cloud"
        class="text-muted"
      />
    </footer>
  </div>
</template>
