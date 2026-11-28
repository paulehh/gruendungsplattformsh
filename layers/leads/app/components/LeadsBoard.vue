<script setup lang="ts">
import type { LeadsBoardCard, LeadsBoardDto } from '#layers/leads/shared/schemas'
import type { BoardColumn } from '#layers/ui/shared/kanban'

/** The team's pipeline as a Kanban board (moving, keyboard, announcements: `UiKanban`). */
const props = defineProps<{
  teamId: string
  teamName: string
  readonly?: boolean
  reloadKey?: number
}>()
const emit = defineEmits<{ setup: [] }>()

const { t } = useI18n()
const format = useFormat()
const today = format.today()

/** Contacts outside the pipeline; shown only when there are some, never a drop target. */
const UNASSIGNED = 'unassigned'

const { data, status, refresh } = await useFetch<LeadsBoardDto>(
  () => `/api/leads/teams/${props.teamId}/board`,
  { default: () => ({ stages: [], unassigned: [] }) },
)
watch(
  () => props.reloadKey,
  () => refresh(),
)

const columns = computed<Array<BoardColumn<LeadsBoardCard>>>(() => {
  const list = data.value.stages.map((stage) => ({ ...stage }))
  if (data.value.unassigned.length) {
    list.unshift({
      id: UNASSIGNED,
      name: t('leads.board.unassigned'),
      items: data.value.unassigned,
    })
  }
  return list
})

const save = (card: LeadsBoardCard, stageId: string, position: number) =>
  $fetch(`/api/leads/contacts/${card.id}/move`, { method: 'POST', body: { stageId, position } })
</script>

<template>
  <div class="ui-stack">
    <UiLoader v-if="status === 'pending' && !data.stages.length" />
    <UiEmptyState
      v-else-if="!data.stages.length"
      icon="view-kanban"
      :title="t('leads.board.empty.title')"
    >
      <p>{{ readonly ? t('leads.board.empty.readOnly') : t('leads.board.empty.text') }}</p>
      <template v-if="!readonly" #actions>
        <UiButton icon="view-kanban" @click="emit('setup')">
          {{ t('leads.team.setupStages') }}
        </UiButton>
      </template>
    </UiEmptyState>

    <UiKanban
      v-else
      :columns="columns"
      :label="`${t('leads.board.label')}: ${teamName}`"
      :hint="t('leads.board.hint')"
      :locked="[UNASSIGNED]"
      :readonly="readonly"
      :count-label="(count) => t('leads.board.count', { count }, count)"
      :empty-label="t('leads.board.emptyColumn')"
      :change-label="(card) => t('leads.board.changeStage', { name: card.name })"
      :moved-label="
        (card, column) => t('leads.board.moved', { name: card.name, stage: column.name })
      "
      :save="save"
    >
      <template #title="{ card }">
        <NuxtLink
          :to="`/kontakte/${teamId}/${card.id}`"
          class="kern-link kern-link--no-visited-state"
        >
          {{ card.name }}
        </NuxtLink>
      </template>
      <template #default="{ card }">
        <p v-if="card.company" class="kern-body kern-body--small">{{ card.company }}</p>
        <div class="ui-row">
          <UiBadge variant="neutral">{{ t(`leads.kinds.${card.kind}`) }}</UiBadge>
          <UiBadge v-if="card.nextStepOn && card.nextStepOn < today" variant="warning">
            {{ t('leads.list.overdue', { date: format.day(card.nextStepOn) }) }}
          </UiBadge>
        </div>
        <p v-if="card.nextStep || card.nextStepOn" class="kern-body kern-body--small ui-muted">
          {{
            [
              card.nextStep,
              card.nextStepOn && card.nextStepOn >= today
                ? t('leads.list.due', { date: format.day(card.nextStepOn) })
                : '',
            ]
              .filter(Boolean)
              .join(' · ')
          }}
        </p>
      </template>
    </UiKanban>
  </div>
</template>
