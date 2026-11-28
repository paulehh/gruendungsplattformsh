<script setup lang="ts">
import { MAX_LEVEL } from '#layers/readiness/shared/types'

/** Team detail tab: compact readiness profile with a link to the full view. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const format = useFormat()
const { data, selectedRound, comparison, dimensions, error } = await useTeamReadiness(
  () => props.teamId,
)

const axes = computed(() =>
  dimensions.value.map((dimension) => ({ id: dimension.id, label: dimension.shortName })),
)
const series = computed(() => {
  const rows = comparison.value?.rows ?? []
  return [
    {
      id: 'self',
      label: t('readiness.kind.self'),
      variant: 1 as const,
      values: rows.map((row) => row.self),
    },
    {
      id: 'external',
      label: t('readiness.kind.external'),
      variant: 2 as const,
      values: rows.map((row) => row.external),
    },
  ].filter((entry) => entry.values.some((value) => value !== null))
})
</script>

<template>
  <UiAlert v-if="error" variant="danger" :title="t('errors.unknown')" />
  <UiEmptyState
    v-else-if="!selectedRound || !comparison"
    icon="radar"
    :title="t('readiness.team.empty.title')"
    :level="3"
  >
    <p>{{ t('readiness.team.empty.advisory') }}</p>
    <template #actions>
      <UiButton :to="`/reifegrad/${teamId}`" icon-right="arrow-forward">{{
        t('readiness.tab.open')
      }}</UiButton>
    </template>
  </UiEmptyState>
  <div v-else class="rd-compare-layout">
    <UiCard
      :title="t('readiness.comparison.profile')"
      :subline="`${selectedRound.title} · ${format.date(selectedRound.closedAt ?? selectedRound.startedAt)}`"
      :level="3"
    >
      <ReadinessLegend />
      <UiRadarChart
        :axes="axes"
        :series="series"
        :max="MAX_LEVEL"
        :title="
          t('readiness.comparison.radarTitle', {
            team: data?.team.name ?? '',
            round: selectedRound.title,
          })
        "
      />
    </UiCard>
    <UiCard :title="t('readiness.tab.summary')" :level="3">
      <ul class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="row in comparison.rows" :key="row.dimensionId" class="ui-row ui-row--between">
          <span class="kern-body">{{ row.name }}</span>
          <span class="kern-body kern-body--small ui-nowrap">
            {{
              t('readiness.tab.levels', { self: row.self ?? '–', external: row.external ?? '–' })
            }}
            <UiBadge v-if="row.deviation === 'major'" variant="warning">{{
              t('readiness.tab.major')
            }}</UiBadge>
          </span>
        </li>
      </ul>
      <template #footer>
        <UiButton :to="`/reifegrad/${teamId}`" icon-right="arrow-forward">{{
          t('readiness.tab.open')
        }}</UiButton>
      </template>
    </UiCard>
  </div>
</template>
