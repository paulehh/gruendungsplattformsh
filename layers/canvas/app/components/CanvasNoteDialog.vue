<script setup lang="ts">
import type { CanvasContent, CanvasNote } from '#layers/canvas/shared/content'
import type { FieldKey } from '#layers/canvas/shared/fields'
import { FIELD_KEYS, MAX_NOTES_PER_FIELD, MAX_NOTE_LENGTH } from '#layers/canvas/shared/fields'
import type { CanvasOperation } from '#layers/canvas/shared/schemas'

/**
 * Edits one note: text, field and position. This is also the way to move a
 * note without dragging (keyboard, switch access, touch).
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  note: CanvasNote | null
  field: FieldKey | null
  content: CanvasContent
  /** Applies operations; resolves to `true` when they were saved. */
  apply: (operations: CanvasOperation[], message: string) => Promise<boolean>
}>()

const { t } = useI18n()

const text = ref('')
const targetField = ref<FieldKey>('key_partners')
const targetIndex = ref(0)
const textError = ref<string | null>(null)
const saving = ref(false)

/** Notes of a field without the edited one – positions refer to this list. */
function others(field: FieldKey) {
  return props.content[field].filter((entry) => entry.id !== props.note?.id)
}

watch(open, (isOpen) => {
  if (!isOpen || !props.note || !props.field) return
  text.value = props.note.text
  targetField.value = props.field
  targetIndex.value = Math.max(
    0,
    props.content[props.field].findIndex((entry) => entry.id === props.note!.id),
  )
  textError.value = null
})

const fieldOptions = computed(() =>
  FIELD_KEYS.map((field) => ({
    value: field,
    label: t(`canvas.fields.${field}.title`),
    disabled: field !== props.field && others(field).length >= MAX_NOTES_PER_FIELD,
  })),
)
const positionOptions = computed(() => {
  const total = others(targetField.value).length + 1
  return Array.from({ length: total }, (_, index) => ({
    value: index,
    label: t('canvas.note.positionOption', { n: index + 1, total }),
  }))
})

function onFieldChange(value: unknown) {
  const field = value as FieldKey
  targetField.value = field
  // In another field the note goes to the end unless a position is chosen.
  const current = props.content[field].findIndex((entry) => entry.id === props.note?.id)
  targetIndex.value = current === -1 ? others(field).length : current
}

async function save() {
  if (!props.note || !props.field) return
  const trimmed = text.value.trim()
  textError.value = trimmed ? null : t('canvas.note.required')
  if (textError.value) return
  const operations: CanvasOperation[] = []
  if (trimmed !== props.note.text) {
    operations.push({ type: 'update', id: props.note.id, text: trimmed })
  }
  const currentIndex = props.content[props.field].findIndex((entry) => entry.id === props.note!.id)
  const moved = targetField.value !== props.field || targetIndex.value !== currentIndex
  if (moved) {
    operations.push({
      type: 'move',
      id: props.note.id,
      field: targetField.value,
      index: Number(targetIndex.value),
    })
  }
  if (!operations.length) {
    open.value = false
    return
  }
  saving.value = true
  const message = moved
    ? t('canvas.note.moved', {
        field: t(`canvas.fields.${targetField.value}.title`),
        position: Number(targetIndex.value) + 1,
      })
    : t('canvas.note.saved')
  try {
    if (await props.apply(operations, message)) open.value = false
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.note || !window.confirm(t('canvas.note.deleteConfirm'))) return
  saving.value = true
  try {
    if (await props.apply([{ type: 'remove', id: props.note.id }], t('canvas.note.deleted'))) {
      open.value = false
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('canvas.note.dialogTitle')">
    <form id="cv-note-form" class="ui-form" novalidate @submit.prevent="save">
      <UiTextarea
        v-model="text"
        :label="t('canvas.note.text')"
        :error="textError"
        :rows="4"
        :maxlength="MAX_NOTE_LENGTH"
        required
      />
      <UiSelect
        :model-value="targetField"
        :label="t('canvas.note.field')"
        :options="fieldOptions"
        required
        @update:model-value="onFieldChange"
      />
      <UiSelect
        v-model="targetIndex"
        :label="t('canvas.note.position')"
        :options="positionOptions"
        required
      />
    </form>
    <template #footer>
      <div class="ui-row ui-row--between cv-dialog-actions">
        <UiButton variant="secondary" icon="delete" :disabled="saving" @click="remove">
          {{ t('canvas.note.delete') }}
        </UiButton>
        <UiButton type="submit" form="cv-note-form" icon="save" :loading="saving">
          {{ t('canvas.note.save') }}
        </UiButton>
      </div>
    </template>
  </UiDialog>
</template>
