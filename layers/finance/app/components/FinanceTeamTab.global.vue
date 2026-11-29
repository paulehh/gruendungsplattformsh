<script setup lang="ts">
import { calculatePrice } from '#layers/finance/shared/pricing'
import type { FinanceTeamDto } from '#layers/finance/shared/schemas'

/** Team detail tab: prices and the plan at a glance (read-only for the advisory team). */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const fmt = useFinanceFormat()
const { data } = await useFetch<FinanceTeamDto>(() => `/api/finance/teams/${props.teamId}`)

const { scenarios } = useFinanceProjection(data)
const prices = computed(() =>
  (data.value?.priceModels ?? []).map((model) => ({ model, calculation: calculatePrice(model) })),
)
</script>

<template>
  <div v-if="data" class="ui-stack ui-stack--lg">
    <div class="ui-row ui-row--between">
      <p class="kern-body">{{ t('finance.tab.lead') }}</p>
      <UiButton :to="`/finanzen/${teamId}`" icon-right="arrow-forward">
        {{ t('finance.tab.open') }}
      </UiButton>
    </div>

    <UiEmptyState
      v-if="!data.plan && prices.length === 0"
      icon="payments"
      :title="t('finance.tab.empty.title')"
      :level="3"
    >
      <p>{{ t('finance.tab.empty.text') }}</p>
    </UiEmptyState>

    <section v-if="data.plan && scenarios" class="ui-stack" aria-labelledby="finance-tab-plan">
      <h3 id="finance-tab-plan" class="kern-title kern-title--small">
        {{ t('finance.tab.plan') }}
      </h3>
      <p class="kern-body kern-body--small ui-muted">
        {{
          t(
            'finance.tab.planMeta',
            {
              start: fmt.monthLong(data.plan.startMonth),
              months: data.plan.months,
              count: data.lines.length,
            },
            data.lines.length,
          )
        }}
      </p>
      <FinanceKpis :projection="scenarios.base" :hint="false" />
    </section>

    <section v-if="prices.length" class="ui-stack" aria-labelledby="finance-tab-prices">
      <h3 id="finance-tab-prices" class="kern-title kern-title--small">
        {{ t('finance.tab.prices') }}
      </h3>
      <div class="ui-table-wrap">
        <table class="kern-table kern-table--small">
          <caption class="kern-sr-only">
            {{
              t('finance.tab.pricesCaption', { team: data.team.name })
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">
                {{ t('finance.prices.fields.name') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('finance.prices.figures.unitCost') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('finance.prices.figures.netPrice') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('finance.prices.figures.margin') }}
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="{ model, calculation } in prices" :key="model.id" class="kern-table__row">
              <th scope="row" class="kern-table__cell">{{ model.name }}</th>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ fmt.cents(calculation.unitCostCents) }}
              </td>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ fmt.cents(calculation.netPriceCents) }}
              </td>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ calculation.marginBp === null ? '–' : fmt.percent(calculation.marginBp) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
