<script setup lang="ts">
import type { PlanProjection, ScenarioKey } from '#layers/finance/shared/plan'
import { scenarioParams, SCENARIO_KEYS } from '#layers/finance/shared/plan'
import type { FinanceTeamDto } from '#layers/finance/shared/schemas'

/** Tab "Szenarien": base, cautious and optimistic plan compared (G3). */
const props = defineProps<{
  data: FinanceTeamDto
  scenarios: Record<ScenarioKey, PlanProjection> | null
  canManage: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const fmt = useFinanceFormat()

const dialogOpen = ref(false)

interface LineSeries {
  id: string
  label: string
  values: number[]
  variant: 1 | 2 | 3
}

const VARIANT: Record<ScenarioKey, 1 | 2 | 3> = { base: 1, cautious: 2, optimistic: 3 }
const name = (key: ScenarioKey) => t(`finance.scenarios.names.${key}`)

const params = computed(() =>
  props.data.plan
    ? SCENARIO_KEYS.map((key) => ({ key, ...scenarioParams(props.data.plan!.scenarios, key) }))
    : [],
)

const series = computed<LineSeries[]>(() =>
  props.scenarios
    ? SCENARIO_KEYS.map((key) => ({
        id: key,
        label: name(key),
        variant: VARIANT[key],
        values: props.scenarios![key].totals.balance,
      }))
    : [],
)
const months = computed(() => props.scenarios?.base.months ?? [])
const xLabels = computed(() => months.value.map((month) => fmt.month(month)))

const description = computed(() => {
  if (!props.scenarios) return ''
  const range = t('finance.scenarios.chartRange', {
    from: fmt.month(months.value[0]!),
    to: fmt.month(months.value[months.value.length - 1]!),
  })
  const parts = SCENARIO_KEYS.map((key) => {
    const kpis = props.scenarios![key].kpis
    return t('finance.scenarios.chartSummary', {
      name: name(key),
      min: fmt.euros(kpis.minBalance),
      month: fmt.month(months.value[kpis.minBalanceMonth]!),
      end: fmt.euros(kpis.endBalance),
    })
  })
  return [range, ...parts].join(' ')
})

const tick = (cents: number) => fmt.euros(cents)

/** Rows of the comparison table: per year, then the key figures. */
const comparison = computed(() => {
  if (!props.scenarios) return []
  const all = props.scenarios
  const years = all.base.years.map((year) => year.index)
  const monthOf = (key: ScenarioKey, index: number | null) =>
    index === null ? t('finance.kpis.breakEvenNone') : fmt.month(all[key].months[index]!)
  const row = (label: string, value: (p: PlanProjection, key: ScenarioKey) => string) => ({
    label,
    values: SCENARIO_KEYS.map((key) => value(all[key], key)),
  })
  return [
    ...years.map((index) =>
      row(t('finance.scenarios.revenueYear', { n: index + 1 }), (p) =>
        fmt.euros(p.years[index]!.revenue),
      ),
    ),
    ...years.map((index) =>
      row(t('finance.scenarios.resultYear', { n: index + 1 }), (p) =>
        fmt.euros(p.years[index]!.result),
      ),
    ),
    row(t('finance.kpis.breakEven'), (p, key) => monthOf(key, p.kpis.breakEvenMonth)),
    row(t('finance.kpis.capitalNeed'), (p) => fmt.euros(p.kpis.capitalNeed)),
    row(
      t('finance.scenarios.minBalance'),
      (p, key) => `${fmt.euros(p.kpis.minBalance)} (${monthOf(key, p.kpis.minBalanceMonth)})`,
    ),
    row(t('finance.scenarios.fundingGap'), (p) =>
      p.kpis.fundingGap > 0 ? fmt.euros(p.kpis.fundingGap) : t('finance.scenarios.noGap'),
    ),
    row(t('finance.kpis.endBalance'), (p) => fmt.euros(p.kpis.endBalance)),
  ]
})
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <UiEmptyState
      v-if="!data.plan || !scenarios"
      icon="compare-arrows"
      :title="t('finance.scenarios.empty.title')"
      :level="2"
    >
      <p>{{ t('finance.scenarios.empty.text') }}</p>
    </UiEmptyState>

    <template v-else>
      <p class="kern-body">{{ t('finance.scenarios.intro') }}</p>

      <section class="ui-stack" aria-labelledby="fin-scenario-params">
        <div class="ui-row ui-row--between">
          <h2 id="fin-scenario-params" class="kern-heading-small">
            {{ t('finance.scenarios.params') }}
          </h2>
          <UiButton v-if="canManage" variant="secondary" icon="tune" @click="dialogOpen = true">
            {{ t('finance.scenarios.edit') }}
          </UiButton>
        </div>
        <div class="ui-table-wrap">
          <table class="kern-table kern-table--small">
            <caption class="kern-sr-only">
              {{
                t('finance.scenarios.paramsCaption')
              }}
            </caption>
            <thead class="kern-table__head">
              <tr class="kern-table__row">
                <th scope="col" class="kern-table__header">{{ t('finance.scenarios.name') }}</th>
                <th scope="col" class="kern-table__header kern-table__header--numeric">
                  {{ t('finance.scenarios.fields.revenueShort') }}
                </th>
                <th scope="col" class="kern-table__header kern-table__header--numeric">
                  {{ t('finance.scenarios.fields.costShort') }}
                </th>
                <th scope="col" class="kern-table__header kern-table__header--numeric">
                  {{ t('finance.scenarios.fields.delayShort') }}
                </th>
              </tr>
            </thead>
            <tbody class="kern-table__body">
              <tr v-for="entry in params" :key="entry.key" class="kern-table__row">
                <th scope="row" class="kern-table__cell">{{ name(entry.key) }}</th>
                <td class="kern-table__cell kern-table__cell--numeric">
                  {{ fmt.percent(entry.revenueBp) }}
                </td>
                <td class="kern-table__cell kern-table__cell--numeric">
                  {{ fmt.percent(entry.costBp) }}
                </td>
                <td class="kern-table__cell kern-table__cell--numeric">
                  {{ t('finance.scenarios.months', { n: entry.delayMonths }, entry.delayMonths) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="ui-stack" aria-labelledby="fin-scenario-chart">
        <h2 id="fin-scenario-chart" class="kern-heading-small">
          {{ t('finance.scenarios.chartTitle') }}
        </h2>
        <figure class="fin-chart">
          <figcaption>
            <ul class="fin-legend" :aria-label="t('finance.scenarios.legend')">
              <li v-for="entry in series" :key="entry.id">
                <svg viewBox="0 0 40 16" aria-hidden="true">
                  <g :class="`ui-chart__series ui-chart__series--${entry.variant}`">
                    <line class="ui-chart__line" x1="2" x2="38" y1="8" y2="8" />
                    <circle
                      v-if="entry.variant === 1"
                      class="ui-chart__marker"
                      cx="20"
                      cy="8"
                      r="4.5"
                    />
                    <rect
                      v-else-if="entry.variant === 2"
                      class="ui-chart__marker"
                      x="16"
                      y="4"
                      width="8"
                      height="8"
                      transform="rotate(45 20 8)"
                    />
                    <polygon v-else class="ui-chart__marker" points="20,2.5 24.8,10.8 15.2,10.8" />
                  </g>
                </svg>
                <span class="kern-body kern-body--small">{{ entry.label }}</span>
              </li>
            </ul>
            <span class="kern-body kern-body--small ui-muted">
              {{ t('finance.scenarios.chartHint') }}
            </span>
          </figcaption>
          <UiLineChart
            :series="series"
            :x-labels="xLabels"
            :title="t('finance.scenarios.chartTitle')"
            :description="description"
            :format-value="fmt.euros"
            :format-tick="tick"
          />
        </figure>

        <details class="fin-table-view">
          <summary>{{ t('finance.scenarios.showTable') }}</summary>
          <div
            class="ui-table-wrap fin-scroll"
            tabindex="0"
            role="region"
            :aria-label="t('finance.scenarios.tableCaption')"
          >
            <table class="kern-table kern-table--small fin-table">
              <caption class="kern-sr-only">
                {{
                  t('finance.scenarios.tableCaption')
                }}
              </caption>
              <thead class="kern-table__head">
                <tr class="kern-table__row">
                  <th scope="col" class="kern-table__header">{{ t('finance.scenarios.month') }}</th>
                  <th
                    v-for="entry in series"
                    :key="entry.id"
                    scope="col"
                    class="kern-table__header kern-table__header--numeric"
                  >
                    {{ entry.label }}
                  </th>
                </tr>
              </thead>
              <tbody class="kern-table__body">
                <tr v-for="(month, index) in months" :key="month" class="kern-table__row">
                  <th scope="row" class="kern-table__cell">{{ fmt.monthLong(month) }}</th>
                  <td
                    v-for="entry in series"
                    :key="entry.id"
                    class="kern-table__cell kern-table__cell--numeric"
                    :class="{ 'fin-negative': (entry.values[index] ?? 0) < 0 }"
                  >
                    {{ fmt.euros(entry.values[index] ?? 0) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section class="ui-stack" aria-labelledby="fin-scenario-kpis">
        <h2 id="fin-scenario-kpis" class="kern-heading-small">
          {{ t('finance.scenarios.compare') }}
        </h2>
        <div
          class="ui-table-wrap fin-scroll"
          tabindex="0"
          role="region"
          :aria-label="t('finance.scenarios.compare')"
        >
          <table class="kern-table kern-table--small fin-table">
            <caption class="kern-sr-only">
              {{
                t('finance.scenarios.compareCaption', { team: data.team.name })
              }}
            </caption>
            <thead class="kern-table__head">
              <tr class="kern-table__row">
                <th scope="col" class="kern-table__header">{{ t('finance.scenarios.figure') }}</th>
                <th
                  v-for="key in SCENARIO_KEYS"
                  :key="key"
                  scope="col"
                  class="kern-table__header kern-table__header--numeric"
                >
                  {{ name(key) }}
                </th>
              </tr>
            </thead>
            <tbody class="kern-table__body">
              <tr v-for="row in comparison" :key="row.label" class="kern-table__row">
                <th scope="row" class="kern-table__cell">{{ row.label }}</th>
                <td
                  v-for="(value, index) in row.values"
                  :key="index"
                  class="kern-table__cell kern-table__cell--numeric"
                >
                  {{ value }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <FinanceScenarioDialog
      v-if="canManage && data.plan"
      v-model:open="dialogOpen"
      :team-id="data.team.id"
      :plan="data.plan"
      @saved="emit('changed')"
    />
  </div>
</template>
