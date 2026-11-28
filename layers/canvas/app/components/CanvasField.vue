<script setup lang="ts">
import type { CanvasNote } from '#layers/canvas/shared/content'
import type { FieldKey } from '#layers/canvas/shared/fields'
import { MAX_NOTES_PER_FIELD, MAX_NOTE_LENGTH } from '#layers/canvas/shared/fields'

/**
 * One field of the canvas: heading, guiding question, notes and the form to
 * add notes. Dragging is optional – every move is also possible through the
 * note dialog (WCAG 2.5.7).
 */
const props = withDefaults(
  defineProps<{
    field: FieldKey
    notes: readonly CanvasNote[]
    editable: boolean
    headingLevel?: 2 | 3
    /** Adds a note; resolves to `true` when it was saved. */
    add: (text: string) => Promise<boolean>
    /** Id of the note being dragged (any field). */
    draggingId?: string | null
    /** Drop marker in this field: before a note id, or `end`. */
    dropMarker?: string | null
  }>(),
  { headingLevel: 2, draggingId: null, dropMarker: null },
)
const emit = defineEmits<{
  edit: [note: CanvasNote]
  dragstart: [event: DragEvent, note: CanvasNote]
  dragend: []
  /** `beforeId` null = end of the field. */
  dragover: [event: DragEvent, beforeId: string | null]
  drop: [event: DragEvent, beforeId: string | null]
}>()

const { t } = useI18n()
const headingId = useId()
const fieldName = computed(() => t(`canvas.fields.${props.field}.title`))
const full = computed(() => props.notes.length >= MAX_NOTES_PER_FIELD)

/** Short form of a note for button labels. */
function short(text: string) {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > 60 ? `${line.slice(0, 57)}…` : line
}

// --- adding ---------------------------------------------------------------------
const adding = ref(false)
const draft = ref('')
const draftError = ref<string | null>(null)
const saving = ref(false)
const formElement = ref<HTMLFormElement | null>(null)

async function openForm() {
  adding.value = true
  await nextTick()
  formElement.value?.querySelector('textarea')?.focus()
}

function closeForm() {
  adding.value = false
  draft.value = ''
  draftError.value = null
}

async function submit() {
  const text = draft.value.trim()
  draftError.value = text ? null : t('canvas.note.required')
  if (draftError.value || saving.value) return
  saving.value = true
  try {
    // The form stays open (and focused) for the next note.
    if (await props.add(text)) draft.value = ''
  } finally {
    saving.value = false
  }
}

function onDraftKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    submit()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closeForm()
  }
}

// --- dropping -------------------------------------------------------------------
/** Pointer in the lower half of a note → insert after it. */
function targetFor(event: DragEvent, index: number): string | null {
  const element = event.currentTarget as HTMLElement
  const rect = element.getBoundingClientRect()
  const after = event.clientY > rect.top + rect.height / 2
  const position = after ? index + 1 : index
  return props.notes[position]?.id ?? null
}
</script>

<template>
  <section
    class="cv-field"
    :class="[`cv-field--${field}`, { 'cv-field--over': dropMarker !== null }]"
    :aria-labelledby="headingId"
    @dragover="editable && draggingId ? emit('dragover', $event, null) : undefined"
    @drop="editable && draggingId ? emit('drop', $event, null) : undefined"
  >
    <header class="cv-field__header">
      <component
        :is="`h${headingLevel}`"
        :id="headingId"
        class="kern-title kern-title--small cv-field__title"
      >
        {{ fieldName }}
      </component>
      <p class="kern-body kern-body--small ui-muted cv-field__hint">
        {{ t(`canvas.fields.${field}.hint`) }}
      </p>
    </header>

    <ul
      v-if="notes.length"
      class="ui-plain-list cv-notes"
      :aria-label="t('canvas.field.notesLabel', { field: fieldName })"
    >
      <li
        v-for="(note, index) in notes"
        :key="note.id"
        class="cv-note"
        :class="{
          'cv-note--dragging': draggingId === note.id,
          'cv-note--drop-before': dropMarker === note.id,
        }"
        :draggable="editable ? 'true' : undefined"
        @dragstart="emit('dragstart', $event, note)"
        @dragend="emit('dragend')"
        @dragover.stop="
          editable && draggingId ? emit('dragover', $event, targetFor($event, index)) : undefined
        "
        @drop.stop="
          editable && draggingId ? emit('drop', $event, targetFor($event, index)) : undefined
        "
      >
        <p class="kern-body kern-body--small cv-note__text">{{ note.text }}</p>
        <UiButton
          v-if="editable"
          variant="tertiary"
          size="x-small"
          icon="edit"
          icon-only
          class="cv-note__edit"
          @click="emit('edit', note)"
        >
          {{ t('canvas.note.edit', { text: short(note.text) }) }}
        </UiButton>
      </li>
    </ul>
    <p v-else class="kern-body kern-body--small ui-muted cv-field__empty">
      {{ t('canvas.field.empty') }}
    </p>
    <div v-if="dropMarker === 'end'" class="cv-field__drop-end" aria-hidden="true" />

    <template v-if="editable">
      <form
        v-if="adding"
        ref="formElement"
        class="cv-field__form"
        novalidate
        @submit.prevent="submit"
        @keydown="onDraftKeydown"
      >
        <UiTextarea
          v-model="draft"
          :label="t('canvas.field.newNote', { field: fieldName })"
          :hint="t('canvas.field.newNoteHint')"
          :error="draftError"
          :rows="2"
          :maxlength="MAX_NOTE_LENGTH"
          required
        />
        <div class="ui-row">
          <UiButton type="submit" size="small" icon="add" :loading="saving" :disabled="full">
            {{ t('canvas.field.save') }}
          </UiButton>
          <UiButton variant="tertiary" size="small" @click="closeForm">
            {{ t('canvas.field.cancel') }}
          </UiButton>
        </div>
      </form>
      <p v-if="full" class="kern-body kern-body--small ui-muted">
        {{ t('canvas.field.full', { n: MAX_NOTES_PER_FIELD }) }}
      </p>
      <div v-else-if="!adding" class="cv-field__actions">
        <!-- aria-label instead of a hidden span: KERN treats buttons containing
             .kern-sr-only as icon-only. The visible text starts the name (SC 2.5.3). -->
        <UiButton
          variant="secondary"
          size="small"
          icon="add"
          block
          :aria-label="`${t('canvas.field.add')} ${t('canvas.field.addTo', { field: fieldName })}`"
          @click="openForm"
        >
          {{ t('canvas.field.add') }}
        </UiButton>
      </div>
    </template>
    <slot name="footer" />
  </section>
</template>
