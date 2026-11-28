<script setup lang="ts">
import type { CrmBoardDto, CrmBoardTeam } from '#layers/crm/shared/schemas'
import type { BoardColumn } from '#layers/ui/shared/kanban'

/** Kanban board of the support phases (moving, keyboard and announcements: `UiKanban`). */
const props = defineProps<{ reloadKey?: number }>()

const { t } = useI18n()

/** Column for teams without a phase; shown only when needed, never a drop target. */
const UNASSIGNED = 'unassigned'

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

const columns = computed<Array<BoardColumn<CrmBoardTeam>>>(() => {
  const list = board.value.columns.map((column) => ({
    id: column.id,
    name: column.name,
    items: column.items,
  }))
  if (board.value.unassigned.length) {
    list.unshift({
      id: UNASSIGNED,
      name: t('crm.teams.kanban.unassigned'),
      items: board.value.unassigned,
    })
  }
  return list
})

const save = (card: CrmBoardTeam, phaseId: string, position: number) =>
  $fetch(`/api/crm/teams/${card.id}/move`, { method: 'POST', body: { phaseId, position } })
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

    <UiKanban
      v-else
      :columns="columns"
      :label="t('crm.teams.kanban.label')"
      :hint="t('crm.teams.kanban.hint')"
      :locked="[UNASSIGNED]"
      :count-label="(count) => t('crm.teams.kanban.count', { count }, count)"
      :empty-label="t('crm.teams.kanban.emptyColumn')"
      :change-label="(card) => t('crm.teams.kanban.changePhase', { name: card.name })"
      :moved-label="
        (card, column) => t('crm.teams.kanban.moved', { name: card.name, phase: column.name })
      "
      :save="save"
    >
      <template #title="{ card }">
        <NuxtLink :to="`/teams/${card.id}`" class="kern-link kern-link--no-visited-state">
          {{ card.name }}
        </NuxtLink>
      </template>
      <template #default="{ card }">
        <p v-if="card.tagline" class="kern-body kern-body--small">{{ card.tagline }}</p>
        <p class="kern-body kern-body--small ui-muted">
          {{ [card.universityName, card.leadAdvisorName].filter(Boolean).join(' · ') }}
        </p>
        <div class="ui-row">
          <UiBadge v-if="card.status === 'paused'" variant="warning">
            {{ t('core.teamStatus.paused') }}
          </UiBadge>
          <UiBadge :variant="card.openTaskCount ? 'info' : 'neutral'">
            {{ t('crm.teams.kanban.openTasks', { count: card.openTaskCount }, card.openTaskCount) }}
          </UiBadge>
        </div>
      </template>
    </UiKanban>
  </div>
</template>
