<script setup lang="ts">
import type { PlanProjection } from '#layers/finance/shared/plan'
import { LINE_KINDS, MONTHS_PER_YEAR } from '#layers/finance/shared/plan'

/** Monthly values of one plan year: every line, sums per kind, result and cash. */
const props = defineProps<{ projection: PlanProjection; teamName: string }>()

const { t } = useI18n()
const fmt = useFinanceFormat()

const year = ref('0')
const yearOptions = computed(() =>
  props.projection.years.map((entry) => ({
    value: String(entry.index),
    label: `${t('finance.plan.yearN', { n: entry.index + 1 })} (${fmt.month(entry.fromMonth)} – ${fmt.month(entry.toMonth)})`,
  })),
)
watch(
  () => props.projection.years.length,
  (count) => {
    if (Number(year.value) >= count) year.value = '0'
  },
)

const start = computed(() => Number(year.value) * MONTHS_PER_YEAR)
const months = computed(() =>
  props.projection.months.slice(start.value, start.value + MONTHS_PER_YEAR),
)
const slice = (values: number[]) => {
  const part = values.slice(start.value, start.value + MONTHS_PER_YEAR)
  return { values: part, total: part.reduce((sum, value) => sum + value, 0) }
}

const groups = computed(() =>
  LINE_KINDS.map((kind) => ({
    kind,
    label: t(`finance.kindsPlural.${kind}`),
    lines: props.projection.lines
      .filter((line) => line.kind === kind)
      .map((line) => ({ id: line.id, label: line.label, ...slice(line.values) })),
    sum: slice(props.projection.totals[kind]),
  })).filter((group) => group.lines.length),
)
const summary = computed(() => [
  { key: 'result', ...slice(props.projection.totals.result) },
  { key: 'cashflow', ...slice(props.projection.totals.cashflow) },
])
const balance = computed(() =>
  props.projection.totals.balance.slice(start.value, start.value + MONTHS_PER_YEAR),
)
const caption = computed(() =>
  t('finance.plan.monthCaption', {
    team: props.teamName,
    year: yearOptions.value[Number(year.value)]?.label ?? '',
  }),
)
const columns = computed(() => months.value.length + 2)
</script>

<template>
  <div class="ui-stack">
    <div class="fin-filter">
      <UiSelect
        v-model="year"
        :label="t('finance.plan.monthYear')"
        :options="yearOptions"
        required
      />
    </div>
    <div class="ui-table-wrap fin-scroll" tabindex="0" role="region" :aria-label="caption">
      <table class="kern-table kern-table--small fin-table">
        <caption class="kern-sr-only">
          {{
            caption
          }}
        </caption>
        <thead class="kern-table__head">
          <tr class="kern-table__row">
            <th scope="col" class="kern-table__header">{{ t('finance.plan.position') }}</th>
            <th
              v-for="month in months"
              :key="month"
              scope="col"
              class="kern-table__header kern-table__header--numeric"
            >
              <abbr :title="fmt.monthLong(month)">{{ fmt.month(month) }}</abbr>
            </th>
            <th scope="col" class="kern-table__header kern-table__header--numeric">
              {{ t('finance.plan.yearTotal') }}
            </th>
          </tr>
        </thead>
        <tbody v-for="group in groups" :key="group.kind" class="kern-table__body">
          <tr class="kern-table__row fin-table__group">
            <th scope="colgroup" :colspan="columns" class="kern-table__cell">
              {{ group.label }}
            </th>
          </tr>
          <tr v-for="line in group.lines" :key="line.id" class="kern-table__row">
            <th scope="row" class="kern-table__cell">{{ line.label }}</th>
            <td
              v-for="(value, index) in line.values"
              :key="index"
              class="kern-table__cell kern-table__cell--numeric"
              :class="{ 'fin-negative': value < 0 }"
            >
              {{ fmt.euros(value) }}
            </td>
            <td
              class="kern-table__cell kern-table__cell--numeric fin-table__sum"
              :class="{ 'fin-negative': line.total < 0 }"
            >
              {{ fmt.euros(line.total) }}
            </td>
          </tr>
          <tr class="kern-table__row">
            <th scope="row" class="kern-table__cell fin-table__sum">
              {{ t('finance.plan.groupSum', { group: group.label }) }}
            </th>
            <td
              v-for="(value, index) in group.sum.values"
              :key="index"
              class="kern-table__cell kern-table__cell--numeric fin-table__sum"
            >
              {{ fmt.euros(value) }}
            </td>
            <td class="kern-table__cell kern-table__cell--numeric fin-table__sum">
              {{ fmt.euros(group.sum.total) }}
            </td>
          </tr>
        </tbody>
        <tbody class="kern-table__body">
          <tr class="kern-table__row fin-table__group">
            <th scope="colgroup" :colspan="columns" class="kern-table__cell">
              {{ t('finance.plan.summary') }}
            </th>
          </tr>
          <tr v-for="row in summary" :key="row.key" class="kern-table__row">
            <th scope="row" class="kern-table__cell fin-table__sum">
              {{ t(`finance.totals.${row.key}`) }}
            </th>
            <td
              v-for="(value, index) in row.values"
              :key="index"
              class="kern-table__cell kern-table__cell--numeric fin-table__sum"
              :class="{ 'fin-negative': value < 0 }"
            >
              {{ fmt.euros(value) }}
            </td>
            <td
              class="kern-table__cell kern-table__cell--numeric fin-table__sum"
              :class="{ 'fin-negative': row.total < 0 }"
            >
              {{ fmt.euros(row.total) }}
            </td>
          </tr>
          <tr class="kern-table__row">
            <th scope="row" class="kern-table__cell fin-table__sum">
              {{ t('finance.totals.balance') }}
            </th>
            <td
              v-for="(value, index) in balance"
              :key="index"
              class="kern-table__cell kern-table__cell--numeric fin-table__sum"
              :class="{ 'fin-negative': value < 0 }"
            >
              {{ fmt.euros(value) }}
            </td>
            <td class="kern-table__cell kern-table__cell--numeric">
              <span class="kern-sr-only">{{ t('finance.plan.noTotal') }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
