<script setup lang="ts">
defineProps<{ label?: string }>()
</script>

<template>
  <div class="ui-loader" role="status">
    <div class="kern-loader kern-loader--visible" aria-hidden="true" />
    <span class="kern-body kern-body--muted">{{ label ?? $t('ui.loading') }}</span>
  </div>
</template>
