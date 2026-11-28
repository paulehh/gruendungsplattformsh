<script setup lang="ts">
import type { CanvasContent, CanvasNote } from '#layers/canvas/shared/content'
import type { FieldKey } from '#layers/canvas/shared/fields'
import { FIELD_KEYS } from '#layers/canvas/shared/fields'
import type { CanvasOperation } from '#layers/canvas/shared/schemas'

/**
 * The nine fields in the classic layout. Notes can be dragged between
 * fields with a pointer; the note dialog offers the same without dragging.
 * Results are announced through the toast live region.
 */
const props = withDefaults(
  defineProps<{
    content: CanvasContent
    editable: boolean
    label: string
    headingLevel?: 2 | 3
    /** Sends operations to the server; throws on failure. */
    apply: (operations: CanvasOperation[]) => Promise<void>
  }>(),
  { headingLevel: 2 },
)

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

// Adding notes is frequent and visible in place: it is only announced to
// screen readers. Moves, edits and deletions also get a visible toast.
const announcement = ref('')
async function announce(message: string) {
  announcement.value = ''
  await nextTick()
  announcement.value = message
}

async function run(
  operations: CanvasOperation[],
  message: string,
  quiet = false,
): Promise<boolean> {
  try {
    await props.apply(operations)
    if (quiet) announce(message)
    else toast.success(message)
    return true
  } catch (error) {
    toast.error(apiError(error))
    return false
  }
}

function addTo(field: FieldKey) {
  return (text: string) =>
    run(
      [{ type: 'add', id: crypto.randomUUID(), field, text }],
      t('canvas.note.added', { field: t(`canvas.fields.${field}.title`) }),
      true,
    )
}
const adders = Object.fromEntries(FIELD_KEYS.map((field) => [field, addTo(field)])) as Record<
  FieldKey,
  (text: string) => Promise<boolean>
>

// --- dialog ---------------------------------------------------------------------
const dialogOpen = ref(false)
const editing = ref<{ note: CanvasNote; field: FieldKey } | null>(null)

function edit(field: FieldKey, note: CanvasNote) {
  editing.value = { note, field }
  dialogOpen.value = true
}

// --- drag and drop ----------------------------------------------------------------
const dragging = ref<{ id: string; field: FieldKey } | null>(null)
const marker = ref<{ field: FieldKey; beforeId: string | null } | null>(null)

function onDragStart(event: DragEvent, field: FieldKey, note: CanvasNote) {
  dragging.value = { id: note.id, field }
  if (event.dataTransfer) {
    event.dataTransfer.setData('text/plain', note.text)
    event.dataTransfer.effectAllowed = 'move'
  }
}
function onDragEnd() {
  dragging.value = null
  marker.value = null
}
function onDragOver(event: DragEvent, field: FieldKey, beforeId: string | null) {
  if (!dragging.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  if (marker.value?.field !== field || marker.value.beforeId !== beforeId) {
    marker.value = { field, beforeId }
  }
}
function markerFor(field: FieldKey): string | null {
  if (marker.value?.field !== field) return null
  return marker.value.beforeId ?? 'end'
}

function onDrop(event: DragEvent, field: FieldKey, beforeId: string | null) {
  const source = dragging.value
  onDragEnd()
  if (!source) return
  event.preventDefault()
  if (beforeId === source.id) return
  // Positions count without the moved note.
  const list = props.content[field].filter((note) => note.id !== source.id)
  const index = beforeId ? list.findIndex((note) => note.id === beforeId) : list.length
  const current = props.content[source.field].findIndex((note) => note.id === source.id)
  if (field === source.field && index === current) return
  run(
    [{ type: 'move', id: source.id, field, index: index === -1 ? list.length : index }],
    t('canvas.note.moved', {
      field: t(`canvas.fields.${field}.title`),
      position: (index === -1 ? list.length : index) + 1,
    }),
  )
}
</script>

<template>
  <div class="ui-stack">
    <p v-if="editable" class="kern-body kern-body--small ui-muted cv-hint">
      {{ t('canvas.note.dragHint') }}
    </p>
    <p class="kern-sr-only" aria-live="polite" aria-atomic="true">{{ announcement }}</p>
    <div class="cv-board" role="group" :aria-label="label">
      <CanvasField
        v-for="field in FIELD_KEYS"
        :key="field"
        :field="field"
        :notes="content[field]"
        :editable="editable"
        :heading-level="headingLevel"
        :add="adders[field]"
        :dragging-id="dragging?.id ?? null"
        :drop-marker="markerFor(field)"
        @edit="(note) => edit(field, note)"
        @dragstart="(event, note) => onDragStart(event, field, note)"
        @dragend="onDragEnd"
        @dragover="(event, beforeId) => onDragOver(event, field, beforeId)"
        @drop="(event, beforeId) => onDrop(event, field, beforeId)"
      >
        <template #footer>
          <slot name="field-footer" :field="field" />
        </template>
      </CanvasField>
    </div>
    <CanvasNoteDialog
      v-if="editable"
      v-model:open="dialogOpen"
      :note="editing?.note ?? null"
      :field="editing?.field ?? null"
      :content="content"
      :apply="(operations, message) => run(operations, message)"
    />
  </div>
</template>
