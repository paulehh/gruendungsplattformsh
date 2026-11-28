<script setup lang="ts">
/** Live region for short confirmations ("Gespeichert"). Mounted once in the layout. */
const { toasts, dismiss } = useToast()
</script>

<template>
  <div class="ui-toaster" role="status" aria-live="polite">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="ui-toast"
      :class="`ui-toast--${toast.variant}`"
    >
      <UiIcon :name="toast.variant === 'danger' ? 'error' : 'check-circle'" size="sm" />
      <span class="kern-body">{{ toast.message }}</span>
      <button type="button" class="ui-toast__close" @click="dismiss(toast.id)">
        <UiIcon name="close" size="sm" :label="$t('ui.dialog.close')" />
      </button>
    </div>
  </div>
</template>
