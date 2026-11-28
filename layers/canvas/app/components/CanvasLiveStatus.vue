<script setup lang="ts">
import type { PresenceEntry } from '#layers/canvas/shared/protocol'
import type { LiveStatus } from '../composables/useCanvasBoard'

/**
 * Connection state of the realtime canvas and who else has it open. The
 * state is a live region (text and icon, never colour alone); the list of
 * people is not, so arrivals are not announced one by one.
 */
const props = defineProps<{
  status: LiveStatus
  people: readonly PresenceEntry[]
  selfId: string | null
  editable: boolean
  /** Shown before the connection starts (server rendering, no JavaScript). */
  fallback: string
}>()

const { t, locale } = useI18n()

const icon = computed(() => {
  switch (props.status) {
    case 'online':
      return 'check-circle'
    case 'offline':
      return 'warning'
    case 'unavailable':
      return 'error'
    default:
      return 'cloud-sync'
  }
})

const text = computed(() => {
  switch (props.status) {
    case 'idle':
      return props.fallback
    case 'online':
      return props.editable ? t('canvas.live.online') : t('canvas.live.onlineReadOnly')
    default:
      return t(`canvas.live.${props.status}`)
  }
})

const others = computed(() => {
  const names = props.people
    .filter((person) => person.userId !== props.selfId)
    .map((person) => person.name)
  return names.length
    ? new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(names)
    : ''
})
</script>

<template>
  <div class="cv-live">
    <p class="kern-body kern-body--small cv-live__status" :data-status="status" role="status">
      <UiIcon :name="icon" size="sm" />
      <span>{{ text }}</span>
    </p>
    <p v-if="others" class="kern-body kern-body--small cv-live__people">
      <UiIcon name="group" size="sm" />
      <span>{{ t('canvas.live.people', { names: others }) }}</span>
    </p>
  </div>
</template>
