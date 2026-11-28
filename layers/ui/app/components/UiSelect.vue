<script setup lang="ts">
const model = defineModel<string | number | null>({ default: '' })
const props = withDefaults(
  defineProps<{
    label: string
    options: ReadonlyArray<{ value: string | number; label: string; disabled?: boolean }>
    hint?: string
    error?: string | null
    required?: boolean
    /** Filters and search fields: neither required nor marked as optional. */
    hideOptional?: boolean
    /** Text of the empty option; omit to force a choice. */
    placeholder?: string
    hideLabel?: boolean
    disabled?: boolean
  }>(),
  { hint: undefined, error: undefined, placeholder: undefined },
)
const id = useId()
const describedBy = computed(
  () =>
    [props.hint && `${id}-hint`, props.error && `${id}-error`].filter(Boolean).join(' ') ||
    undefined,
)
</script>

<template>
  <div class="kern-form-input" :class="{ 'kern-form-input--error': error }">
    <label class="kern-label" :class="{ 'kern-sr-only': hideLabel }" :for="id">
      {{ label }}
      <span v-if="!required && !hideOptional" class="kern-label__optional"
        >– {{ $t('ui.form.optional') }}</span
      >
    </label>
    <div v-if="hint" :id="`${id}-hint`" class="kern-hint">{{ hint }}</div>
    <div class="kern-form-input__select-wrapper">
      <select
        :id="id"
        v-model="model"
        class="kern-form-input__select"
        :class="{ 'kern-form-input__select--error': error }"
        :required="required"
        :disabled="disabled"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
      >
        <option v-if="placeholder !== undefined" value="">{{ placeholder }}</option>
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
        >
          {{ option.label }}
        </option>
      </select>
    </div>
    <p v-if="error" :id="`${id}-error`" class="kern-error" role="alert">
      <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
      <span class="kern-body">{{ error }}</span>
    </p>
  </div>
</template>
