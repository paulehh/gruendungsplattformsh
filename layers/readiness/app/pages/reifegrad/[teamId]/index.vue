<script setup lang="ts">
import { MAX_LEVEL } from '#layers/readiness/shared/types'

definePageMeta({ module: 'readiness', access: 'readiness.status.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const format = useFormat()
const { isAdvisoryTeam } = usePermissions()

const teamId = computed(() => String(route.params.teamId))
const readiness = await useTeamReadiness(teamId)
if (readiness.error.value || !readiness.data.value) {
  throw createError({ statusCode: readiness.error.value?.statusCode ?? 404, fatal: true })
}
const {
  data,
  refresh,
  dimensions,
  side,
  latest,
  step,
  comparableRounds,
  selectedRoundId,
  selectedRound,
  comparison,
  history,
  rounds,
} = readiness

useHead({ title: () => t('readiness.team.title', { team: data.value?.team.name ?? '' }) })

const TABS = ['vergleich', 'vorschlaege', 'verlauf'] as const
const tab = computed<string>({
  get: () =>
    TABS.includes(route.query.tab as (typeof TABS)[number]) ? String(route.query.tab) : 'vergleich',
  set: (value) =>
    router.replace({ query: { ...route.query, tab: value === 'vergleich' ? undefined : value } }),
})
const tabs = computed(() => [
  { id: 'vergleich', label: t('readiness.team.tabs.comparison') },
  { id: 'vorschlaege', label: t('readiness.team.tabs.suggestions') },
  { id: 'verlauf', label: t('readiness.team.tabs.history') },
])

const roundOptions = computed(() =>
  comparableRounds.value.map((round) => ({
    value: round.id,
    label: `${round.title} · ${format.date(round.closedAt ?? round.startedAt)} · ${t(`readiness.roundStatus.${round.status}`)}`,
  })),
)
const roundModel = computed<string>({
  get: () => selectedRound.value?.id ?? '',
  set: (value) => (selectedRoundId.value = value),
})

const radarAxes = computed(() =>
  dimensions.value.map((dimension) => ({ id: dimension.id, label: dimension.shortName })),
)
const radarSeries = computed(() => {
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
  ].filter((series) => series.values.some((value) => value !== null))
})
/** The team has submitted, the external assessment exists but is not released to the team yet. */
const externalHidden = computed(
  () =>
    side.value === 'team' &&
    selectedRound.value?.external?.status === 'submitted' &&
    !selectedRound.value.external.visible,
)
</script>

<template>
  <UiPageHeader
    v-if="data"
    :title="t('readiness.team.title', { team: data.team.name })"
    :lead="t('readiness.team.lead', { model: data.model.name })"
    :back-to="isAdvisoryTeam ? '/reifegrad' : undefined"
    :back-label="t('readiness.overview.title')"
  />

  <template v-if="data">
    <ReadinessStatusCard
      :team-id="teamId"
      :latest="latest"
      :step="step"
      :side="side"
      :dimensions="dimensions"
      :permissions="data.permissions"
      @changed="refresh()"
    />

    <UiEmptyState
      v-if="comparableRounds.length === 0"
      icon="radar"
      :title="t('readiness.team.empty.title')"
    >
      <p>
        {{ side === 'team' ? t('readiness.team.empty.team') : t('readiness.team.empty.advisory') }}
      </p>
    </UiEmptyState>

    <template v-else>
      <UiSelect
        v-if="roundOptions.length > 1"
        v-model="roundModel"
        class="rd-round-select"
        :label="t('readiness.team.round')"
        :options="roundOptions"
        required
      />

      <UiTabs v-model="tab" :tabs="tabs" :label="t('readiness.team.tabs.label')">
        <template #default="{ active }">
          <section
            v-if="active === 'vergleich' && comparison"
            class="ui-stack ui-stack--lg"
            :aria-label="t('readiness.team.tabs.comparison')"
          >
            <h2 class="kern-heading-medium">
              {{ t('readiness.comparison.title', { round: selectedRound?.title ?? '' }) }}
            </h2>
            <UiAlert
              v-if="externalHidden"
              variant="info"
              :title="t('readiness.comparison.externalHidden.title')"
            >
              <p class="kern-body">{{ t('readiness.comparison.externalHidden.text') }}</p>
            </UiAlert>
            <UiAlert
              v-else-if="comparison.complete && comparison.majorCount > 0"
              variant="warning"
              :title="
                t(
                  'readiness.comparison.majorTitle',
                  { n: comparison.majorCount },
                  comparison.majorCount,
                )
              "
            >
              <p class="kern-body">{{ t('readiness.comparison.majorText') }}</p>
            </UiAlert>
            <div class="rd-compare-layout">
              <UiCard :title="t('readiness.comparison.profile')" :level="3">
                <ReadinessLegend />
                <UiRadarChart
                  :axes="radarAxes"
                  :series="radarSeries"
                  :max="MAX_LEVEL"
                  :title="
                    t('readiness.comparison.radarTitle', {
                      team: data.team.name,
                      round: selectedRound?.title ?? '',
                    })
                  "
                />
              </UiCard>
              <UiCard :title="t('readiness.comparison.byDimension')" :level="3">
                <ReadinessComparison
                  :comparison="comparison"
                  :dimensions="dimensions"
                  :hints="data?.hints"
                />
              </UiCard>
            </div>
          </section>

          <section
            v-else-if="active === 'vorschlaege'"
            class="ui-stack ui-stack--lg"
            :aria-label="t('readiness.team.tabs.suggestions')"
          >
            <h2 class="kern-heading-medium">{{ t('readiness.suggestions.title') }}</h2>
            <p class="kern-body kern-body--muted">{{ t('readiness.suggestions.lead') }}</p>
            <ReadinessSuggestions
              :team-id="teamId"
              :round="selectedRound"
              :dimensions="dimensions"
              :can-manage="data.permissions.canManageSuggestions"
            />
          </section>

          <section
            v-else-if="active === 'verlauf'"
            class="ui-stack ui-stack--lg"
            :aria-label="t('readiness.team.tabs.history')"
          >
            <h2 class="kern-heading-medium">{{ t('readiness.history.title') }}</h2>
            <UiAlert
              v-if="rounds.length < 2"
              variant="info"
              :title="t('readiness.history.single')"
            />
            <UiCard :title="t('readiness.history.chartTitle')" :level="3">
              <ReadinessHistory :history="history" />
            </UiCard>
            <div class="ui-table-wrap">
              <table class="kern-table">
                <caption class="kern-title">
                  {{
                    t('readiness.history.rounds')
                  }}
                </caption>
                <thead class="kern-table__head">
                  <tr class="kern-table__row">
                    <th scope="col" class="kern-table__header kern-table__header--numeric">
                      {{ t('readiness.history.number') }}
                    </th>
                    <th scope="col" class="kern-table__header">{{ t('readiness.team.round') }}</th>
                    <th scope="col" class="kern-table__header">
                      {{ t('readiness.history.started') }}
                    </th>
                    <th scope="col" class="kern-table__header">
                      {{ t('readiness.history.status') }}
                    </th>
                    <th scope="col" class="kern-table__header">{{ t('readiness.kind.self') }}</th>
                    <th scope="col" class="kern-table__header">
                      {{ t('readiness.kind.external') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="kern-table__body">
                  <tr
                    v-for="(round, index) in [...rounds].reverse()"
                    :key="round.id"
                    class="kern-table__row"
                  >
                    <td class="kern-table__cell kern-table__cell--numeric">{{ index + 1 }}</td>
                    <th scope="row" class="kern-table__cell">{{ round.title }}</th>
                    <td class="kern-table__cell">{{ format.date(round.startedAt) }}</td>
                    <td class="kern-table__cell">
                      {{ t(`readiness.roundStatus.${round.status}`) }}
                    </td>
                    <td class="kern-table__cell">
                      {{ t(`readiness.assessmentStatus.${round.self?.status ?? 'none'}`) }}
                    </td>
                    <td class="kern-table__cell">
                      {{ t(`readiness.assessmentStatus.${round.external?.status ?? 'none'}`) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>
      </UiTabs>
    </template>
  </template>
</template>
