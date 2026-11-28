<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'info' | 'success' | 'warning' | 'danger' | 'neutral'
    small?: boolean
  }>(),
  { variant: 'info', small: true },
)
</script>

<template>
  <span
    class="kern-badge"
    :class="[
      variant === 'neutral' ? 'ui-badge--neutral' : `kern-badge--${variant}`,
      small && 'kern-badge--small',
    ]"
  >
    <span class="kern-label" :class="{ 'kern-label--small': small }"><slot /></span>
  </span>
</template>
