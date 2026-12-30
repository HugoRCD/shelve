<script setup lang="ts">
const props = defineProps<{
  date: Date | string
  label: string
}>()

const dateObj = computed(() => {
  return typeof props.date === 'string' ? new Date(props.date) : props.date
})

const rtf = new Intl.RelativeTimeFormat('en-US', {
  numeric: 'auto',
  style: 'short'
})

function getRelativeTime(date: Date) {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  const absDiffMs = Math.abs(diffMs)
  const seconds = Math.floor(absDiffMs / 1000)
  const minutes = Math.floor(absDiffMs / (1000 * 60))
  const hours = Math.floor(absDiffMs / (1000 * 60 * 60))
  const days = Math.floor(absDiffMs / (1000 * 60 * 60 * 24))
  const weeks = Math.floor(absDiffMs / (1000 * 60 * 60 * 24 * 7))
  const months = Math.floor(absDiffMs / (1000 * 60 * 60 * 24 * 30))
  const years = Math.floor(absDiffMs / (1000 * 60 * 60 * 24 * 365))

  const sign = diffMs >= 0 ? -1 : 1

  if (years > 0) return rtf.format(sign * years, 'year')
  if (months > 0) return rtf.format(sign * months, 'month')
  if (weeks > 0) return rtf.format(sign * weeks, 'week')
  if (days > 0) return rtf.format(sign * days, 'day')
  if (hours > 0) return rtf.format(sign * hours, 'hour')
  if (minutes > 0) return rtf.format(sign * minutes, 'minute')
  if (seconds > 10) return rtf.format(sign * seconds, 'second')

  return 'just now'
}

const relativeTime = computed(() => getRelativeTime(dateObj.value))

const exact = computed(() => dateObj.value.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'medium' }))
</script>

<template>
  <time :datetime="dateObj.toISOString()" :title="`${label}: ${exact}`" class="text-sm text-nowrap text-muted tabular-nums">{{ relativeTime }}</time>
</template>
