<script setup lang="ts">
import type { EditableColumn } from '#layers/ui/shared/kanban'

/**
 * Editable, ordered list of names – e.g. the columns of a Kanban board:
 * rename in place, reorder with buttons (no dragging), add and remove.
 * Moves are announced in a live region; the focus stays on the moved row.
 * Call `validate()` (exposed) before saving: it marks empty and duplicate
 * names at the field and focuses the first one.
 */
const rows = defineModel<EditableColumn[]>({ required: true })
const props = withDefaults(
  defineProps<{
    /** Label of the name field in row `position` (1-based). */
    nameLabel: (position: number) => string
    /** Name used in button labels while a row has none yet. */
    fallbackName: (position: number) => string
    addLabel: string
    max: number
    maxlength?: number
    /** Why a row cannot be removed (shown at the row), or `null`. */
    removeBlocked?: (row: EditableColumn) => string | null
    /** Extra information at a row, e.g. how many cards it holds. */
    rowHint?: (row: EditableColumn) => string | undefined
    requiredMessage?: string
    duplicateMessage?: string
  }>(),
  {
    maxlength: 60,
    removeBlocked: () => null,
    rowHint: () => undefined,
    requiredMessage: undefined,
    duplicateMessage: undefined,
  },
)

const { t } = useI18n()
const listId = useId()
const announcement = ref('')
let counter = 0

const label = (row: EditableColumn, index: number) =>
  row.name.trim() || props.fallbackName(index + 1)

function focusRow(key: string, part: 'input' | 'up' | 'down' = 'input') {
  const target = part === 'input' ? 'input' : `[data-part="${part}"]`
  nextTick(() => {
    document
      .querySelector<HTMLElement>(`#${CSS.escape(listId)} [data-row="${key}"] ${target}`)
      ?.focus()
  })
}

function add() {
  const row: EditableColumn = { key: `new-${++counter}`, name: '', error: null }
  rows.value = [...rows.value, row]
  focusRow(row.key)
}

function move(index: number, step: -1 | 1) {
  const target = index + step
  if (target < 0 || target >= rows.value.length) return
  const next = [...rows.value]
  const [row] = next.splice(index, 1)
  next.splice(target, 0, row!)
  rows.value = next
  announcement.value = t('ui.listEditor.moved', {
    name: label(row!, target),
    position: target + 1,
    total: next.length,
  })
  // Keep the focus on the same button unless the row reached the edge.
  const part =
    step === -1 ? (target === 0 ? 'down' : 'up') : target === next.length - 1 ? 'up' : 'down'
  focusRow(row!.key, part)
}

function remove(index: number) {
  const next = rows.value.filter((_, i) => i !== index)
  rows.value = next
  const neighbour = next[Math.min(index, next.length - 1)]
  if (neighbour) focusRow(neighbour.key)
}

function validate(): boolean {
  const names = new Set<string>()
  for (const row of rows.value) {
    const name = row.name.trim().toLocaleLowerCase('de')
    row.error = !name
      ? (props.requiredMessage ?? t('ui.listEditor.required'))
      : names.has(name)
        ? (props.duplicateMessage ?? t('ui.listEditor.duplicate'))
        : null
    names.add(name)
  }
  const invalid = rows.value.find((row) => row.error)
  if (invalid) focusRow(invalid.key)
  return !invalid
}

defineExpose({ validate })
</script>

<template>
  <div class="ui-stack">
    <p class="kern-sr-only" aria-live="polite" aria-atomic="true">{{ announcement }}</p>
    <ol :id="listId" class="ui-plain-list ui-stack">
      <li
        v-for="(row, index) in rows"
        :key="row.key"
        :data-row="row.key"
        class="ui-list-editor__row"
      >
        <UiInput
          v-model="row.name"
          class="ui-list-editor__name"
          :label="nameLabel(index + 1)"
          :hint="rowHint(row)"
          :error="row.error"
          :maxlength="maxlength"
          autocomplete="off"
          required
        />
        <div class="ui-row ui-list-editor__actions">
          <UiButton
            variant="tertiary"
            size="small"
            icon="arrow-upward"
            icon-only
            data-part="up"
            :disabled="index === 0"
            @click="move(index, -1)"
          >
            {{ t('ui.listEditor.up', { name: label(row, index) }) }}
          </UiButton>
          <UiButton
            variant="tertiary"
            size="small"
            icon="arrow-downward"
            icon-only
            data-part="down"
            :disabled="index === rows.length - 1"
            @click="move(index, 1)"
          >
            {{ t('ui.listEditor.down', { name: label(row, index) }) }}
          </UiButton>
          <UiButton
            variant="tertiary"
            size="small"
            icon="delete"
            icon-only
            :disabled="Boolean(removeBlocked(row))"
            @click="remove(index)"
          >
            {{ t('ui.listEditor.remove', { name: label(row, index) }) }}
          </UiButton>
        </div>
        <p
          v-if="removeBlocked(row)"
          class="kern-body kern-body--small ui-muted ui-list-editor__note"
        >
          {{ removeBlocked(row) }}
        </p>
      </li>
    </ol>
    <div>
      <UiButton variant="secondary" icon="add" :disabled="rows.length >= max" @click="add">
        {{ addLabel }}
      </UiButton>
    </div>
  </div>
</template>
