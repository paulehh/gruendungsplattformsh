<script setup lang="ts">
const model = defineModel<boolean>({ default: false })
defineProps<{
  label: string
  /** Extra context for screen readers, appended to the visible label (e.g. the row's title). */
  srSuffix?: string
  hint?: string
  disabled?: boolean
}>()
const id = useId()
</script>

<template>
  <div class="kern-form-check">
    <input
      :id="id"
      v-model="model"
      class="kern-form-check__checkbox"
      type="checkbox"
      :disabled="disabled"
      :aria-describedby="hint ? `${id}-hint` : undefined"
    />
    <label class="kern-label" :for="id"
      >{{ label }}<span v-if="srSuffix" class="kern-sr-only">: {{ srSuffix }}</span></label
    >
    <div v-if="hint" :id="`${id}-hint`" class="kern-hint ui-check-hint">{{ hint }}</div>
  </div>
</template>
