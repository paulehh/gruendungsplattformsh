<script setup lang="ts">
import type { ModelDto, TeamStatusDto } from '#layers/readiness/shared/types'

definePageMeta({ module: 'readiness', access: 'readiness.status.read' })

const { t } = useI18n()
const format = useFormat()
const { isAdvisoryTeam } = usePermissions()
useHead({ title: () => t('readiness.overview.title') })

const { data: statuses } = await useFetch<TeamStatusDto[]>('/api/readiness/teams', {
  default: () => [],
})
const { data: model } = await useFetch<ModelDto>('/api/readiness/model')

// Founders with exactly one team go straight to it.
if (!isAdvisoryTeam.value && statuses.value.length === 1) {
  await navigateTo(`/reifegrad/${statuses.value[0]!.teamId}`, { replace: true })
}

/** Teams that wait for the advisory team come first. */
function needsExternal(status: TeamStatusDto) {
  return (
    status.roundStatus === 'open' &&
    status.selfStatus === 'submitted' &&
    status.externalStatus !== 'submitted'
  )
}
const sorted = computed(() =>
  [...statuses.value].sort(
    (a, b) =>
      Number(needsExternal(b)) - Number(needsExternal(a)) ||
      a.teamName.localeCompare(b.teamName, 'de'),
  ),
)

function stateLabel(status: TeamStatusDto): {
  variant: 'warning' | 'info' | 'success' | 'neutral'
  label: string
} {
  if (!status.roundId) return { variant: 'neutral', label: t('readiness.overview.state.none') }
  if (needsExternal(status))
    return { variant: 'warning', label: t('readiness.overview.state.needsExternal') }
  if (status.roundStatus === 'closed')
    return { variant: 'success', label: t('readiness.overview.state.closed') }
  return { variant: 'info', label: t('readiness.overview.state.open') }
}
</script>

<template>
  <UiPageHeader
    :title="t('readiness.overview.title')"
    :lead="isAdvisoryTeam ? t('readiness.overview.leadAdvisory') : t('readiness.overview.leadTeam')"
  />

  <UiEmptyState
    v-if="sorted.length === 0"
    icon="radar"
    :title="t('readiness.overview.empty.title')"
  >
    <p>
      {{
        isAdvisoryTeam ? t('readiness.overview.empty.advisory') : t('readiness.overview.empty.team')
      }}
    </p>
  </UiEmptyState>

  <div v-else class="ui-table-wrap">
    <table class="kern-table">
      <caption class="kern-sr-only">
        {{
          t('readiness.overview.caption')
        }}
      </caption>
      <thead class="kern-table__head">
        <tr class="kern-table__row">
          <th scope="col" class="kern-table__header">{{ t('readiness.overview.team') }}</th>
          <th scope="col" class="kern-table__header">{{ t('readiness.overview.status') }}</th>
          <th
            v-for="dimension in model?.dimensions ?? []"
            :key="dimension.id"
            scope="col"
            class="kern-table__header kern-table__header--numeric"
          >
            <abbr :title="dimension.name" class="rd-abbr">{{ dimension.shortName }}</abbr>
          </th>
          <th scope="col" class="kern-table__header kern-table__header--numeric">
            {{ t('readiness.overview.average') }}
          </th>
          <th scope="col" class="kern-table__header">{{ t('readiness.overview.deviations') }}</th>
        </tr>
      </thead>
      <tbody class="kern-table__body">
        <tr v-for="status in sorted" :key="status.teamId" class="kern-table__row">
          <th scope="row" class="kern-table__cell">
            <NuxtLink
              :to="`/reifegrad/${status.teamId}`"
              class="kern-link kern-link--no-visited-state"
            >
              {{ status.teamName }}
            </NuxtLink>
            <br />
            <span class="kern-body kern-body--small ui-muted">
              {{ status.phaseName ?? '–' }}
              <template v-if="status.roundTitle && status.updatedAt">
                · {{ status.roundTitle }}, {{ format.date(status.updatedAt) }}
              </template>
            </span>
          </th>
          <td class="kern-table__cell">
            <UiBadge :variant="stateLabel(status).variant">{{ stateLabel(status).label }}</UiBadge>
          </td>
          <td
            v-for="dimension in model?.dimensions ?? []"
            :key="dimension.id"
            class="kern-table__cell kern-table__cell--numeric"
          >
            {{ status.levels[dimension.key] ?? '–' }}
          </td>
          <td class="kern-table__cell kern-table__cell--numeric">
            {{ status.average === null ? '–' : format.decimal(status.average) }}
          </td>
          <td class="kern-table__cell">
            <UiBadge v-if="status.majorDeviations > 0" variant="warning">
              {{
                t('readiness.overview.major', { n: status.majorDeviations }, status.majorDeviations)
              }}
            </UiBadge>
            <span v-else class="ui-muted">–</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-if="sorted.length" class="kern-body kern-body--small ui-muted">
    {{ t('readiness.overview.hint') }}
  </p>
</template>
