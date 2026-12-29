<script setup lang="ts">
const { where } = defineProps<{ where: 'user' | 'admin' }>()

const route = useRoute()
const items = getNavigation(where).map(({ name, icon, to }) => ({ label: name, icon, value: to }))

const active = computed({
  get: () => route.path,
  set: (to) => {
    navigateTo(to)
  },
})
</script>

<template>
  <UTabs
    v-model="active"
    :items
    :content="false"
    variant="link"
    class="-mb-px"
    :ui="{ list: 'border-b-0 overflow-x-auto no-scrollbar', trigger: 'shrink-0', indicator: 'bottom-0' }"
  />
</template>
