<script setup lang="ts">
import { motion } from 'motion-v'
import { parseCliAuthorizeRedirect } from '~~/shared/cli-authorize'

const { title, auth: { isGithubEnabled, isGoogleEnabled, isEmailEnabled } } = useAppConfig()

definePageMeta({
  layout: 'auth',
  middleware: 'guest'
})

const route = useRoute()
const showOtp = ref(false)
const email = ref(route.query.email as string || '')
const prefilledOtp = ref(route.query.otp as string || '')
const redirectUrl = computed(() => route.query.redirect as string || '')
const cliAuthorize = computed(() => parseCliAuthorizeRedirect(redirectUrl.value))
const authMode = ref<'oauth' | 'email'>('oauth')

const pageTitle = computed(() =>
  cliAuthorize.value.isCliAuthorize ? 'Authorize Shelve CLI' : `Sign in to ${title}`,
)

const pageSubtitle = computed(() =>
  cliAuthorize.value.isCliAuthorize
    ? 'Sign in to continue CLI authorization.'
    : 'Welcome to the future of environment management.',
)

if (email.value && prefilledOtp.value) {
  authMode.value = 'email'
  showOtp.value = true
}

if (route.query.error === 'github' || route.query.error === 'google') {
  toast.error(`An error occurred while logging in with ${route.query.error}.`, {
    duration: Infinity,
    closeButton: false,
    action: {
      label: 'Dismiss',
      onClick: () => useRouter().push('/login')
    }
  })
}

if (route.query.error === 'unverified-email') {
  toast.error('Your GitHub or Google account needs a verified primary email to sign in. Verify it with the provider, then try again.', {
    duration: Infinity,
    closeButton: false,
    action: {
      label: 'Dismiss',
      onClick: () => useRouter().push('/login')
    }
  })
}

if (route.query.error === 'invalid-otp') {
  toast.error('Invalid or expired verification code. Please try again.', {
    duration: Infinity,
    closeButton: false,
    action: {
      label: 'Dismiss',
      onClick: () => useRouter().push('/login')
    }
  })
  authMode.value = 'email'
  showOtp.value = true
}

if (route.query.error === 'otp-verification') {
  toast.error('Verification failed. Please try again.', {
    duration: Infinity,
    closeButton: false,
    action: {
      label: 'Dismiss',
      onClick: () => useRouter().push('/login')
    }
  })
  authMode.value = 'email'
}

const handledErrors = ['github', 'google', 'unverified-email', 'invalid-otp', 'otp-verification']
if (typeof route.query.error === 'string' && !handledErrors.includes(route.query.error)) {
  toast.error('Sign-in failed. Please try again.', {
    description: route.query.error,
    duration: Infinity,
    closeButton: false,
    action: {
      label: 'Dismiss',
      onClick: () => useRouter().push('/login')
    }
  })
}

function handleEmailSubmitted(submittedEmail: string) {
  email.value = submittedEmail
  showOtp.value = true
}

function handleBackToEmail() {
  showOtp.value = false
  email.value = ''
  prefilledOtp.value = ''
  const router = useRouter()
  router.replace({ query: {} })
}

function handleOtpVerified() {
  const router = useRouter()
  router.replace({ query: {} })
}

useSeoMeta({
  title: () => (cliAuthorize.value.isCliAuthorize ? 'Authorize CLI' : 'Login'),
  titleTemplate: '%s - Shelve',
})
</script>

<template>
  <AuthPage :title="pageTitle">
    <template #description>
      {{ pageSubtitle }}
    </template>
    <template v-if="cliAuthorize.isCliAuthorize && cliAuthorize.userCode" #header>
      <p class="mt-4 font-mono text-lg tracking-[0.35em] text-highlighted tabular-nums">
        {{ cliAuthorize.userCode }}
      </p>
    </template>

    <div class="p-6 sm:p-8">
      <!-- OAuth Buttons -->
      <motion.div
        v-if="authMode === 'oauth'"
        class="flex flex-col gap-3 w-full"
        :initial="{ opacity: 0, y: 20 }"
        :animate="{ opacity: 1, y: 0 }"
        :exit="{ opacity: 0, y: -20 }"
        :transition="{ duration: 0.3 }"
      >
        <AuthButton v-if="isGithubEnabled" icon="simple-icons:github" label="Sign in with GitHub" provider="github" :redirect-url />
        <AuthButton v-if="isGoogleEnabled" icon="simple-icons:google" label="Sign in with Google" provider="google" :redirect-url />

        <motion.div
          v-if="isEmailEnabled && (isGithubEnabled || isGoogleEnabled)"
          class="flex items-center gap-3 my-2"
          :initial="{ opacity: 0, scaleX: 0 }"
          :animate="{ opacity: 1, scaleX: 1 }"
          :transition="{ delay: 0.2, duration: 0.4 }"
        >
          <div class="flex-1 h-px bg-(--ui-border)" />
          <span class="text-xs text-muted">or</span>
          <div class="flex-1 h-px bg-(--ui-border)" />
        </motion.div>

        <UButton
          v-if="isEmailEnabled"
          variant="outline"
          size="lg"
          icon="lucide:mail"
          block
          label="Continue with Email"
          @click="authMode = 'email'"
        />
      </motion.div>

      <!-- Email/OTP Form -->
      <motion.div
        v-else-if="authMode === 'email'"
        class="w-full space-y-4"
        :initial="{ opacity: 0, x: 20 }"
        :animate="{ opacity: 1, x: 0 }"
        :exit="{ opacity: 0, x: -20 }"
        :transition="{ duration: 0.3 }"
      >
        <motion.div
          v-if="!showOtp"
          :initial="{ opacity: 0, y: 10 }"
          :animate="{ opacity: 1, y: 0 }"
          :exit="{ opacity: 0, y: -10 }"
          :transition="{ duration: 0.2 }"
        >
          <AuthEmailForm @email-submitted="handleEmailSubmitted" />
          <div class="mt-4 text-center">
            <UButton
              variant="link"
              size="sm"
              icon="lucide:arrow-left"
              label="Back to social login"
              @click="authMode = 'oauth'"
            />
          </div>
        </motion.div>

        <motion.div
          v-else
          :initial="{ opacity: 0, y: 10 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{ duration: 0.3, delay: 0.1 }"
        >
          <AuthOtpForm
            :email
            :prefilled-otp
            :redirect-url
            @back-to-email="handleBackToEmail"
            @otp-verified="handleOtpVerified"
          />
        </motion.div>
      </motion.div>
    </div>
  </AuthPage>
</template>
