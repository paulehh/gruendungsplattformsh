<script setup lang="ts">
import type { CanvasOverviewRowDto } from '#layers/canvas/shared/schemas'

definePageMeta({ module: 'canvas', access: 'canvas.board.read' })

const { t } = useI18n()
const format = useFormat()
const { isAdvisoryTeam } = usePermissions()
useHead({ title: () => t('canvas.title') })

const { data: rows } = await useFetch<CanvasOverviewRowDto[]>('/api/canvas/boards', {
  default: () => [],
})

// Founders with exactly one team go straight to its canvas.
if (!isAdvisoryTeam.value && rows.value.length === 1) {
  await navigateTo(`/canvas/${rows.value[0]!.teamId}`, { replace: true })
}
</script>

<template>
  <UiPageHeader
    :title="t('canvas.title')"
    :lead="isAdvisoryTeam ? t('canvas.overview.leadAdvisory') : t('canvas.overview.leadTeam')"
  />

  <UiEmptyState
    v-if="rows.length === 0"
    icon="view-quilt"
    :title="t('canvas.overview.empty.title')"
  >
    <p>
      {{ isAdvisoryTeam ? t('canvas.overview.empty.advisory') : t('canvas.overview.empty.team') }}
    </p>
  </UiEmptyState>

  <div v-else class="ui-table-wrap">
    <table class="kern-table">
      <caption class="kern-sr-only">
        {{
          t('canvas.overview.caption')
        }}
      </caption>
      <thead class="kern-table__head">
        <tr class="kern-table__row">
          <th scope="col" class="kern-table__header">{{ t('canvas.overview.team') }}</th>
          <th scope="col" class="kern-table__header">{{ t('canvas.overview.phase') }}</th>
          <th scope="col" class="kern-table__header kern-table__header--numeric">
            {{ t('canvas.overview.filled') }}
          </th>
          <th scope="col" class="kern-table__header kern-table__header--numeric">
            {{ t('canvas.overview.notes') }}
          </th>
          <th scope="col" class="kern-table__header kern-table__header--numeric">
            {{ t('canvas.overview.openComments') }}
          </th>
          <th scope="col" class="kern-table__header">{{ t('canvas.overview.updatedAt') }}</th>
        </tr>
      </thead>
      <tbody class="kern-table__body">
        <tr v-for="row in rows" :key="row.teamId" class="kern-table__row">
          <th scope="row" class="kern-table__cell">
            <NuxtLink :to="`/canvas/${row.teamId}`" class="kern-link kern-link--no-visited-state">
              {{ row.teamName }}
            </NuxtLink>
          </th>
          <td class="kern-table__cell">{{ row.phaseName ?? '–' }}</td>
          <template v-if="row.boardId">
            <td class="kern-table__cell kern-table__cell--numeric">
              {{ t('canvas.overview.filledValue', { n: row.filledFields }) }}
            </td>
            <td class="kern-table__cell kern-table__cell--numeric">{{ row.noteCount }}</td>
            <td class="kern-table__cell kern-table__cell--numeric">
              <UiBadge v-if="row.openComments > 0" variant="warning">{{
                row.openComments
              }}</UiBadge>
              <template v-else>0</template>
            </td>
            <td class="kern-table__cell">
              {{ row.updatedAt ? format.dateTime(row.updatedAt) : '–' }}
            </td>
          </template>
          <td v-else colspan="4" class="kern-table__cell ui-muted">
            {{ t('canvas.overview.notCreated') }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
