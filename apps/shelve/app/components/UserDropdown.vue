<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { Role } from '@types'

const { loggedIn, user } = useAuth()
const colorMode = useColorMode()

const links = getNavigation('user').map(({ name, icon, to }) => ({ label: name, icon, to, exact: true }))

const items = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: user.value?.username || '',
      avatar: {
        src: user.value?.avatar || ''
      },
      type: 'label'
    }
  ],
  links,
  user.value?.role === Role.ADMIN ? [{ label: 'Administration', icon: 'lucide:shield-check', to: '/admin' }] : [],
  [
    {
      label: `${colorMode.value === 'dark' ? 'Light' : 'Dark'} mode`,
      icon: colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon',
      onSelect: () => {
        colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
      }
    }
  ],
  [
    {
      label: 'Sign out',
      icon: 'lucide:log-out',
      onSelect: async () => await useLogout()
    }
  ]
])
</script>

<template>
  <UDropdownMenu
    v-if="loggedIn"
    :items
    :content="{
      align: 'end',
      side: 'bottom',
    }"
    :ui="{
      content: 'w-48'
    }"
  >
    <button type="button" class="cursor-pointer rounded-full outline-offset-2 outline-inverted/40 focus-visible:outline-2" aria-label="Account menu">
      <UAvatar :src="user.avatar" :alt="user.username" size="sm" class="ring ring-default" />
    </button>
  </UDropdownMenu>
</template>
