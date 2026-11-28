<script setup lang="ts" generic="T extends { id: string; name: string }">
import type { BoardColumn, KeyboardMove } from '#layers/ui/shared/kanban'
import { keyboardTarget, locateCard, moveCard } from '#layers/ui/shared/kanban'

/**
 * Kanban board with three ways to move a card:
 *  - drag and drop with a pointer,
 *  - a select on each card (no dragging, WCAG 2.5.7),
 *  - the keyboard: activate the move button, arrow keys, Enter/Space to drop,
 *    Escape to cancel.
 * Moves are applied optimistically and rolled back if `save` fails.
 *
 * `columns` is copied once per change of the array – pass a stable value
 * (a ref or computed), not an expression that builds a new array per render.
 * Slots: `title` (name of the card, e.g. a link) and the default slot
 * (details below the name), both with `{ card, column }`.
 */
const props = withDefaults(
  defineProps<{
    columns: Array<BoardColumn<T>>
    /** Accessible name of the board. */
    label: string
    /** Explains the ways to move a card; omitted when read-only. */
    hint?: string
    /** Columns that show cards but take none (e.g. "without phase"). */
    locked?: string[]
    readonly?: boolean
    countLabel: (count: number) => string
    emptyLabel: string
    /** Label of the select on a card (default „Spalte ändern: <Name>“). */
    changeLabel?: (card: T) => string
    /** Status message after a saved move. */
    movedLabel?: (card: T, column: BoardColumn<T>) => string
    /** Persists a move; reject to roll it back. */
    save?: (card: T, columnId: string, index: number) => Promise<unknown>
  }>(),
  {
    hint: undefined,
    locked: () => [],
    readonly: false,
    changeLabel: undefined,
    movedLabel: undefined,
    save: undefined,
  },
)

const { t } = useI18n()
const changeText = (card: T) =>
  props.changeLabel?.(card) ?? t('ui.kanban.change', { name: card.name })
const movedText = (card: T, column: BoardColumn<T>) =>
  props.movedLabel?.(card, column) ?? t('ui.kanban.moved', { name: card.name, column: column.name })
const toast = useToast()
const apiError = useApiError()
const boardId = useId()
const hintId = `${boardId}-hint`

const board = shallowRef<Array<BoardColumn<T>>>([])
watch(
  () => props.columns,
  (columns) => {
    board.value = columns.map((column) => ({ ...column, items: [...column.items] }))
  },
  { immediate: true },
)

const movable = computed(() => !props.readonly && Boolean(props.save))
const isLocked = (column: BoardColumn<T>) => props.locked.includes(column.id)
const targetOptions = computed(() =>
  board.value
    .filter((column) => !isLocked(column))
    .map((column) => ({ value: column.id, label: column.name })),
)

// --- announcements and focus -----------------------------------------------------
const announcement = ref('')
const boardElement = ref<HTMLElement | null>(null)

/**
 * A card that changes its column is rendered as a new element, so the move
 * button is looked up again after every move to give it the focus back.
 */
function focusHandle(cardId: string) {
  boardElement.value?.querySelector<HTMLElement>(`[data-card-handle="${cardId}"]`)?.focus()
}

function describe(key: 'position' | 'dropped', cardId: string): string {
  const location = locateCard(board.value, cardId)
  if (!location) return ''
  const column = board.value[location.columnIndex]!
  return t(`ui.kanban.${key}`, {
    name: column.items[location.index]!.name,
    column: column.name,
    position: location.index + 1,
    total: column.items.length,
  })
}

// --- saving -------------------------------------------------------------------------
async function commit(cardId: string, snapshot: Array<BoardColumn<T>>) {
  const before = locateCard(snapshot, cardId)
  const after = locateCard(board.value, cardId)
  if (!props.save || !after) return
  if (before?.columnId === after.columnId && before.index === after.index) return
  const column = board.value[after.columnIndex]!
  const card = column.items[after.index]!
  try {
    await props.save(card, column.id, after.index)
    toast.success(movedText(card, column))
  } catch (error) {
    board.value = snapshot
    toast.error(`${t('ui.kanban.moveFailed')} ${apiError(error)}`)
  }
}

// --- select: move to the end of another column -----------------------------------
function changeColumn(card: T, columnId: unknown) {
  if (typeof columnId !== 'string' || !columnId) return
  const snapshot = board.value
  const target = snapshot.find((column) => column.id === columnId)
  if (!target) return
  board.value = moveCard(snapshot, card.id, columnId, target.items.length)
  nextTick(() => focusHandle(card.id))
  commit(card.id, snapshot)
}

// --- pointer: drag and drop ---------------------------------------------------------
const dragging = ref<string | null>(null)
const overColumn = ref<string | null>(null)

function onDragStart(event: DragEvent, card: T) {
  dragging.value = card.id
  if (event.dataTransfer) {
    event.dataTransfer.setData('text/plain', card.id)
    event.dataTransfer.effectAllowed = 'move'
  }
}
function onDragEnd() {
  dragging.value = null
  overColumn.value = null
}
function onDragOver(event: DragEvent, column: BoardColumn<T>) {
  if (!dragging.value || isLocked(column)) return
  event.preventDefault()
  overColumn.value = column.id
}
function onDrop(event: DragEvent, column: BoardColumn<T>, index?: number) {
  const cardId = dragging.value
  if (!cardId || isLocked(column)) return
  event.preventDefault()
  const snapshot = board.value
  board.value = moveCard(snapshot, cardId, column.id, index ?? column.items.length)
  onDragEnd()
  commit(cardId, snapshot)
}

// --- keyboard: pick up, move, drop ----------------------------------------------------
const grabbed = shallowRef<{ id: string; snapshot: Array<BoardColumn<T>> } | null>(null)
/** True while a card is re-rendered in another column and focus is restored. */
let refocusing = false

const ARROWS: Record<string, KeyboardMove> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

function toggleGrab(card: T) {
  if (grabbed.value?.id === card.id) {
    drop()
    return
  }
  grabbed.value = { id: card.id, snapshot: board.value }
  announcement.value = t('ui.kanban.grabbed', { name: card.name })
}

function drop() {
  const state = grabbed.value
  if (!state) return
  grabbed.value = null
  announcement.value = describe('dropped', state.id)
  commit(state.id, state.snapshot)
}

function onHandleKeydown(event: KeyboardEvent, card: T) {
  const state = grabbed.value
  if (state?.id !== card.id) return
  if (event.key === 'Escape') {
    event.preventDefault()
    board.value = state.snapshot
    grabbed.value = null
    announcement.value = t('ui.kanban.cancelled', { name: card.name })
    refocus(card.id)
    return
  }
  const direction = ARROWS[event.key]
  if (!direction) return
  event.preventDefault()
  const target = keyboardTarget(board.value, card.id, direction, props.locked)
  if (!target) {
    announcement.value = t('ui.kanban.edge')
    return
  }
  board.value = moveCard(board.value, card.id, target.columnId, target.index)
  announcement.value = describe('position', card.id)
  refocus(card.id)
}

function refocus(cardId: string) {
  refocusing = true
  nextTick(() => {
    focusHandle(cardId)
    refocusing = false
  })
}

/** Leaving the move button with a card picked up drops it where it is. */
function onHandleBlur(card: T) {
  if (!refocusing && grabbed.value?.id === card.id) drop()
}
</script>

<template>
  <div class="ui-stack">
    <p
      v-if="movable && hint"
      :id="hintId"
      class="kern-body kern-body--small ui-muted ui-kanban__hint"
    >
      {{ hint }}
    </p>
    <p v-if="movable" class="kern-sr-only" aria-live="assertive" aria-atomic="true">
      {{ announcement }}
    </p>

    <div ref="boardElement" class="ui-kanban" role="group" :aria-label="label">
      <section
        v-for="column in board"
        :key="column.id"
        class="ui-kanban__column"
        :class="{ 'ui-kanban__column--over': overColumn === column.id }"
        :aria-labelledby="`${boardId}-col-${column.id}`"
        @dragover="movable && onDragOver($event, column)"
        @drop="movable && onDrop($event, column)"
      >
        <header class="ui-kanban__header">
          <h2 :id="`${boardId}-col-${column.id}`" class="kern-title kern-title--small">
            {{ column.name }}
          </h2>
          <UiBadge variant="neutral">{{ countLabel(column.items.length) }}</UiBadge>
        </header>

        <p v-if="!column.items.length" class="kern-body kern-body--small ui-muted ui-kanban__empty">
          {{ emptyLabel }}
        </p>
        <ul v-else class="ui-plain-list ui-kanban__list">
          <li
            v-for="(card, index) in column.items"
            :key="card.id"
            class="ui-kanban-card"
            :class="{
              'ui-kanban-card--movable': movable,
              'ui-kanban-card--dragging': dragging === card.id,
              'ui-kanban-card--grabbed': grabbed?.id === card.id,
            }"
            :draggable="movable ? 'true' : undefined"
            @dragstart="movable && onDragStart($event, card)"
            @dragend="onDragEnd"
            @drop.stop="movable && onDrop($event, column, index)"
          >
            <div class="ui-kanban-card__top">
              <span class="ui-kanban-card__name">
                <slot name="title" :card="card" :column="column">{{ card.name }}</slot>
              </span>
              <button
                v-if="movable"
                :data-card-handle="card.id"
                type="button"
                class="kern-btn kern-btn--tertiary kern-btn--small ui-btn--icon-only ui-kanban-card__handle"
                :aria-pressed="grabbed?.id === card.id"
                :aria-describedby="hint ? hintId : undefined"
                :disabled="isLocked(column)"
                @click="toggleGrab(card)"
                @keydown="onHandleKeydown($event, card)"
                @blur="onHandleBlur(card)"
              >
                <UiIcon name="drag-indicator" />
                <span class="kern-label kern-sr-only">{{
                  t('ui.kanban.move', { name: card.name })
                }}</span>
              </button>
            </div>
            <slot :card="card" :column="column" />
            <UiSelect
              v-if="movable"
              class="ui-kanban-card__column"
              :model-value="isLocked(column) ? '' : column.id"
              :label="changeText(card)"
              :options="targetOptions"
              :placeholder="isLocked(column) ? column.name : undefined"
              hide-label
              required
              @update:model-value="changeColumn(card, $event)"
            />
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
