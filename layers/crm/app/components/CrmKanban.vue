<script setup lang="ts">
import type { KeyboardMove } from '#layers/crm/shared/kanban'
import { keyboardTarget, locateCard, moveCard } from '#layers/crm/shared/kanban'
import type { CrmBoardDto, CrmBoardTeam } from '#layers/crm/shared/schemas'

/**
 * Kanban board of the support phases. Three ways to move a team:
 *  - drag and drop with a pointer,
 *  - the "Phase ändern" select on each card (no dragging, WCAG 2.5.7),
 *  - the keyboard: activate the move button, arrow keys, Enter/Space to drop,
 *    Escape to cancel.
 * Moves are applied optimistically and rolled back if the server refuses.
 */
const props = defineProps<{ reloadKey?: number }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const hintId = useId()

/** Column for teams without a phase; shown only when needed, never a drop target. */
const UNASSIGNED = 'unassigned'

interface Column {
  id: string
  name: string
  items: CrmBoardTeam[]
}

// Awaited: the local copy below must be filled before the server renders
// (watchers do not run again during SSR).
const {
  data: board,
  status,
  refresh,
} = await useFetch<CrmBoardDto>('/api/crm/board', {
  default: () => ({ columns: [], unassigned: [] }),
})
watch(
  () => props.reloadKey,
  () => refresh(),
)

const columns = ref<Column[]>([])
watch(
  board,
  (dto) => {
    const list: Column[] = dto.columns.map((column) => ({
      id: column.id,
      name: column.name,
      items: [...column.items],
    }))
    if (dto.unassigned.length) {
      list.unshift({
        id: UNASSIGNED,
        name: t('crm.teams.kanban.unassigned'),
        items: [...dto.unassigned],
      })
    }
    columns.value = list
  },
  { immediate: true },
)

const phaseOptions = computed(() =>
  columns.value
    .filter((column) => column.id !== UNASSIGNED)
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
  const location = locateCard(columns.value, cardId)
  if (!location) return ''
  const column = columns.value[location.columnIndex]!
  return t(`crm.teams.kanban.${key}`, {
    name: column.items[location.index]!.name,
    phase: column.name,
    position: location.index + 1,
    total: column.items.length,
  })
}

// --- saving -------------------------------------------------------------------------
async function commit(cardId: string, snapshot: Column[]) {
  const before = locateCard(snapshot, cardId)
  const after = locateCard(columns.value, cardId)
  if (!after || (before?.columnId === after.columnId && before.index === after.index)) return
  const column = columns.value[after.columnIndex]!
  const name = column.items[after.index]!.name
  try {
    await $fetch(`/api/crm/teams/${cardId}/move`, {
      method: 'POST',
      body: { phaseId: column.id, position: after.index },
    })
    toast.success(t('crm.teams.kanban.moved', { name, phase: column.name }))
  } catch (error) {
    columns.value = snapshot
    toast.error(`${t('crm.teams.kanban.moveFailed')} ${apiError(error)}`)
  }
}

// --- select: move to the end of another phase -------------------------------------
function changePhase(card: CrmBoardTeam, phaseId: unknown) {
  if (typeof phaseId !== 'string' || !phaseId) return
  const snapshot = columns.value
  const target = snapshot.find((column) => column.id === phaseId)
  if (!target) return
  columns.value = moveCard(snapshot, card.id, phaseId, target.items.length)
  nextTick(() => focusHandle(card.id))
  commit(card.id, snapshot)
}

// --- pointer: drag and drop ---------------------------------------------------------
const dragging = ref<string | null>(null)
const overColumn = ref<string | null>(null)

function onDragStart(event: DragEvent, card: CrmBoardTeam) {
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
function onDragOver(event: DragEvent, column: Column) {
  if (!dragging.value || column.id === UNASSIGNED) return
  event.preventDefault()
  overColumn.value = column.id
}
function onDrop(event: DragEvent, column: Column, index?: number) {
  const cardId = dragging.value
  if (!cardId || column.id === UNASSIGNED) return
  event.preventDefault()
  const snapshot = columns.value
  columns.value = moveCard(snapshot, cardId, column.id, index ?? column.items.length)
  onDragEnd()
  commit(cardId, snapshot)
}

// --- keyboard: pick up, move, drop ----------------------------------------------------
const grabbed = ref<{ id: string; snapshot: Column[] } | null>(null)
/** True while a card is re-rendered in another column and focus is restored. */
let refocusing = false

const ARROWS: Record<string, KeyboardMove> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

function toggleGrab(card: CrmBoardTeam) {
  if (grabbed.value?.id === card.id) {
    drop()
    return
  }
  grabbed.value = { id: card.id, snapshot: columns.value }
  announcement.value = t('crm.teams.kanban.grabbed', { name: card.name })
}

function drop() {
  const state = grabbed.value
  if (!state) return
  grabbed.value = null
  announcement.value = describe('dropped', state.id)
  commit(state.id, state.snapshot)
}

function onHandleKeydown(event: KeyboardEvent, card: CrmBoardTeam) {
  const state = grabbed.value
  if (state?.id !== card.id) return
  if (event.key === 'Escape') {
    event.preventDefault()
    columns.value = state.snapshot
    grabbed.value = null
    announcement.value = t('crm.teams.kanban.cancelled', { name: card.name })
    refocus(card.id)
    return
  }
  const direction = ARROWS[event.key]
  if (!direction) return
  event.preventDefault()
  const target = keyboardTarget(columns.value, card.id, direction, [UNASSIGNED])
  if (!target) {
    announcement.value = t('crm.teams.kanban.edge')
    return
  }
  columns.value = moveCard(columns.value, card.id, target.columnId, target.index)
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
function onHandleBlur(card: CrmBoardTeam) {
  if (!refocusing && grabbed.value?.id === card.id) drop()
}
</script>

<template>
  <div class="ui-stack">
    <UiLoader v-if="status === 'pending' && !columns.length" />
    <UiEmptyState
      v-else-if="!columns.length"
      icon="view-kanban"
      :title="t('crm.teams.kanban.empty.title')"
    >
      <p>{{ t('crm.teams.kanban.empty.text') }}</p>
    </UiEmptyState>

    <template v-else>
      <p :id="hintId" class="kern-body kern-body--small ui-muted crm-kanban__hint">
        {{ t('crm.teams.kanban.hint') }}
      </p>
      <p class="kern-sr-only" aria-live="assertive" aria-atomic="true">{{ announcement }}</p>

      <div
        ref="boardElement"
        class="crm-kanban"
        role="group"
        :aria-label="t('crm.teams.kanban.label')"
      >
        <section
          v-for="column in columns"
          :key="column.id"
          class="crm-kanban__column"
          :class="{ 'crm-kanban__column--over': overColumn === column.id }"
          :aria-labelledby="`${hintId}-col-${column.id}`"
          @dragover="onDragOver($event, column)"
          @drop="onDrop($event, column)"
        >
          <header class="crm-kanban__header">
            <h2 :id="`${hintId}-col-${column.id}`" class="kern-title kern-title--small">
              {{ column.name }}
            </h2>
            <UiBadge variant="neutral">
              {{ t('crm.teams.kanban.count', { count: column.items.length }, column.items.length) }}
            </UiBadge>
          </header>

          <p
            v-if="!column.items.length"
            class="kern-body kern-body--small ui-muted crm-kanban__empty"
          >
            {{ t('crm.teams.kanban.emptyColumn') }}
          </p>
          <ul v-else class="ui-plain-list crm-kanban__list">
            <li
              v-for="(card, index) in column.items"
              :key="card.id"
              class="crm-card"
              :class="{
                'crm-card--dragging': dragging === card.id,
                'crm-card--grabbed': grabbed?.id === card.id,
              }"
              draggable="true"
              @dragstart="onDragStart($event, card)"
              @dragend="onDragEnd"
              @drop.stop="onDrop($event, column, index)"
            >
              <div class="crm-card__top">
                <NuxtLink
                  :to="`/teams/${card.id}`"
                  class="kern-link kern-link--no-visited-state crm-card__name"
                >
                  {{ card.name }}
                </NuxtLink>
                <button
                  :data-card-handle="card.id"
                  type="button"
                  class="kern-btn kern-btn--tertiary kern-btn--small ui-btn--icon-only crm-card__handle"
                  :aria-pressed="grabbed?.id === card.id"
                  :aria-describedby="hintId"
                  :disabled="column.id === UNASSIGNED"
                  @click="toggleGrab(card)"
                  @keydown="onHandleKeydown($event, card)"
                  @blur="onHandleBlur(card)"
                >
                  <UiIcon name="drag-indicator" />
                  <span class="kern-label kern-sr-only">{{
                    t('crm.teams.kanban.move', { name: card.name })
                  }}</span>
                </button>
              </div>
              <p v-if="card.tagline" class="kern-body kern-body--small">{{ card.tagline }}</p>
              <p class="kern-body kern-body--small ui-muted">
                {{ [card.universityName, card.leadAdvisorName].filter(Boolean).join(' · ') }}
              </p>
              <div class="ui-row">
                <UiBadge v-if="card.status === 'paused'" variant="warning">
                  {{ t('core.teamStatus.paused') }}
                </UiBadge>
                <UiBadge :variant="card.openTaskCount ? 'info' : 'neutral'">
                  {{
                    t(
                      'crm.teams.kanban.openTasks',
                      { count: card.openTaskCount },
                      card.openTaskCount,
                    )
                  }}
                </UiBadge>
              </div>
              <UiSelect
                class="crm-card__phase"
                :model-value="column.id === UNASSIGNED ? '' : column.id"
                :label="t('crm.teams.kanban.changePhase', { name: card.name })"
                :options="phaseOptions"
                :placeholder="
                  column.id === UNASSIGNED ? t('crm.teams.kanban.unassigned') : undefined
                "
                hide-label
                required
                @update:model-value="changePhase(card, $event)"
              />
            </li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>
