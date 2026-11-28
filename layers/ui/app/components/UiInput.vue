<script setup lang="ts">
const model = defineModel<string | number | null>({ default: '' })
const props = withDefaults(
  defineProps<{
    label: string
    type?:
      | 'text'
      | 'email'
      | 'password'
      | 'number'
      | 'date'
      | 'datetime-local'
      | 'url'
      | 'tel'
      | 'search'
      | 'color'
    hint?: string
    error?: string | null
    required?: boolean
    /** Filters and search fields: neither required nor marked as optional. */
    hideOptional?: boolean
    autocomplete?: string
    placeholder?: string
    min?: number | string
    max?: number | string
    maxlength?: number
    disabled?: boolean
    /** Shown and selectable, but not editable (e.g. a link to copy). */
    readonly?: boolean
    hideLabel?: boolean
    inputmode?: 'text' | 'decimal' | 'numeric' | 'email' | 'url' | 'search'
    step?: number | string
  }>(),
  {
    type: 'text',
    hint: undefined,
    error: undefined,
    autocomplete: undefined,
    placeholder: undefined,
    min: undefined,
    max: undefined,
    maxlength: undefined,
    inputmode: undefined,
    step: undefined,
  },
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
    <input
      :id="id"
      v-model="model"
      class="kern-form-input__input"
      :class="{ 'kern-form-input__input--error': error }"
      :type="type"
      :required="required"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :min="min"
      :max="max"
      :maxlength="maxlength"
      :disabled="disabled"
      :readonly="readonly"
      :inputmode="inputmode"
      :step="step"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
    />
    <p v-if="error" :id="`${id}-error`" class="kern-error" role="alert">
      <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
      <span class="kern-body">{{ error }}</span>
    </p>
  </div>
</template>
