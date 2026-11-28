<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    variant?: 'info' | 'success' | 'warning' | 'danger'
    title: string
    /** `alert` interrupts screen readers; use `status` for calm confirmations. */
    live?: 'alert' | 'status' | 'off'
  }>(),
  { variant: 'info', live: 'off' },
)
const role = computed(() => (props.live === 'off' ? undefined : props.live))
</script>

<template>
  <div class="kern-alert" :class="`kern-alert--${variant}`" :role="role">
    <div class="kern-alert__header">
      <span class="kern-icon" :class="`kern-icon--${variant}`" aria-hidden="true" />
      <span class="kern-title">{{ title }}</span>
    </div>
    <div v-if="$slots.default" class="kern-alert__body">
      <slot />
    </div>
  </div>
</template>
