<script setup lang="ts">
import type { NuxtError } from '#app'

type ErrorProps = {
  error: NuxtError
}

const { error } = defineProps<ErrorProps>()
console.error(error)

const router = useRouter()
const { clear } = useAuth()

const handleError = () => clearError({ redirect: '/' })
const goBack = () => {
  clearError()
  router.back()
}

const clearCache = async () => {
  if ('caches' in window) {
    try {
      const cacheNames = await caches.keys()
      await Promise.all(cacheNames.map(name => caches.delete(name)))
      window.location.reload()
    } catch (err) {
      console.error('Error clearing cache:', err)
    }
  }
}

const clearCookies = async () => {
  document.cookie.split(';').forEach(cookie => {
    const [name] = cookie.split('=')
    document.cookie = `${name?.trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  })
  await clear()
  navigateTo('/login')
}

const clearLocalStorage = () => {
  localStorage.clear()
  window.location.reload()
}
</script>

<template>
  <div class="relative isolate flex min-h-dvh w-full flex-col overflow-clip">
    <AuthPage :title="error.statusCode === 404 ? 'Page not found' : 'Something went wrong'">
      <template #description>
        {{ error.statusCode === 404 ? 'The link is wrong, or the page has moved.' : 'Refresh the page, or try again later.' }}
      </template>
      <div class="flex flex-col gap-3 p-6 sm:p-8">
        <UButton block size="lg" label="Go home" @click="handleError" />
        <UButton block size="lg" variant="outline" label="Go back" @click="goBack" />
      </div>
      <template #footer>
        <UDrawer
          :title="`Error ${error.statusCode}`"
          description="Clearing what this browser stored can fix an error that keeps coming back."
          direction="right"
          :handle="false"
          :ui="{ content: 'w-full max-w-md' }"
        >
          <UButton label="Error details" variant="ghost" size="sm" class="mt-6 text-muted" />
          <template #body>
            <pre class="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap text-default ring ring-default">{{ error }}</pre>
          </template>
          <template #footer>
            <div class="flex flex-wrap gap-2">
              <UButton variant="outline" size="sm" label="Clear cache" @click="clearCache" />
              <UButton variant="outline" size="sm" label="Clear cookies" @click="clearCookies" />
              <UButton variant="outline" size="sm" label="Clear local storage" @click="clearLocalStorage" />
            </div>
          </template>
        </UDrawer>
      </template>
    </AuthPage>
  </div>
</template>
