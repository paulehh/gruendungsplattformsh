<script setup lang="ts">
import type { PlanProjection, PlanYear } from '#layers/finance/shared/plan'

/** Yearly sums of one scenario: revenue, costs, result, cash flow and cash at year end. */
const props = defineProps<{ projection: PlanProjection; caption: string }>()

const { t } = useI18n()
const fmt = useFinanceFormat()

const ROWS: Array<{ key: keyof PlanYear; strong?: boolean }> = [
  { key: 'revenue' },
  { key: 'cost' },
  { key: 'result', strong: true },
  { key: 'investment' },
  { key: 'funding' },
  { key: 'cashflow', strong: true },
  { key: 'endBalance', strong: true },
]
const rows = computed(() =>
  ROWS.map((row) => ({
    ...row,
    label: t(`finance.totals.${row.key}`),
    values: props.projection.years.map((year) => year[row.key] as number),
  })),
)
</script>

<template>
  <div class="ui-table-wrap fin-scroll" tabindex="0" role="region" :aria-label="caption">
    <table class="kern-table kern-table--small fin-table">
      <caption class="kern-sr-only">
        {{
          caption
        }}
      </caption>
      <thead class="kern-table__head">
        <tr class="kern-table__row">
          <td class="kern-table__header" />
          <th
            v-for="year in projection.years"
            :key="year.index"
            scope="col"
            class="kern-table__header kern-table__header--numeric"
          >
            {{ t('finance.plan.yearN', { n: year.index + 1 }) }}
            <span class="kern-body kern-body--small ui-muted fin-block">
              {{ fmt.month(year.fromMonth) }} – {{ fmt.month(year.toMonth) }}
            </span>
          </th>
        </tr>
      </thead>
      <tbody class="kern-table__body">
        <tr v-for="row in rows" :key="row.key" class="kern-table__row">
          <th scope="row" class="kern-table__cell" :class="{ 'fin-table__sum': row.strong }">
            {{ row.label }}
          </th>
          <td
            v-for="(value, index) in row.values"
            :key="index"
            class="kern-table__cell kern-table__cell--numeric"
            :class="{ 'fin-table__sum': row.strong, 'fin-negative': value < 0 }"
          >
            {{ fmt.euros(value) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
