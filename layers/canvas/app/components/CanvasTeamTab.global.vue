<script setup lang="ts">
import { countFilledFields } from '#layers/canvas/shared/content'
import { FIELD_KEYS } from '#layers/canvas/shared/fields'
import type { CanvasTeamDto } from '#layers/canvas/shared/schemas'

/** Team detail tab: the canvas as a compact, read-only summary. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const format = useFormat()
const { data } = await useFetch<CanvasTeamDto>(() => `/api/canvas/teams/${props.teamId}`)
const board = computed(() => data.value?.board ?? null)
</script>

<template>
  <UiEmptyState v-if="!board" icon="view-quilt" :title="t('canvas.board.empty.title')" :level="3">
    <p>{{ t('canvas.tab.empty') }}</p>
  </UiEmptyState>
  <div v-else class="ui-stack">
    <div class="ui-row ui-row--between">
      <p class="kern-body cv-meta">
        {{
          t('canvas.tab.summary', {
            filled: countFilledFields(board.content),
            notes: t('canvas.field.count', board.noteCount),
          })
        }}
        · {{ format.dateTime(board.updatedAt) }}
      </p>
      <UiButton :to="`/canvas/${teamId}`" icon-right="arrow-forward">
        {{ t('canvas.tab.open') }}
      </UiButton>
    </div>
    <div class="cv-summary">
      <section v-for="field in FIELD_KEYS" :key="field" class="cv-summary__field">
        <h3 class="kern-title kern-title--small">{{ t(`canvas.fields.${field}.title`) }}</h3>
        <ul v-if="board.content[field].length" class="kern-body">
          <li v-for="note in board.content[field]" :key="note.id" class="cv-note__text">
            {{ note.text }}
          </li>
        </ul>
        <p v-else class="kern-body kern-body--small ui-muted">{{ t('canvas.field.empty') }}</p>
      </section>
    </div>
  </div>
</template>
