<script setup lang="ts">
import type { PlanProjection } from '#layers/finance/shared/plan'

/** Key figures of one scenario of the plan, with a warning when cash runs out. */
const props = defineProps<{ projection: PlanProjection }>()

const { t } = useI18n()
const fmt = useFinanceFormat()

const kpis = computed(() => props.projection.kpis)
const monthOf = (index: number | null) =>
  index === null ? null : fmt.month(props.projection.months[index]!)
</script>

<template>
  <div class="ui-stack">
    <dl class="fin-kpis">
      <div>
        <dt>{{ t('finance.kpis.revenue') }}</dt>
        <dd>{{ fmt.euros(kpis.revenue) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.kpis.result') }}</dt>
        <dd :class="{ 'fin-negative': kpis.result < 0 }">{{ fmt.euros(kpis.result) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.kpis.breakEven') }}</dt>
        <dd>{{ monthOf(kpis.breakEvenMonth) ?? t('finance.kpis.breakEvenNone') }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.kpis.capitalNeed') }}</dt>
        <dd>{{ fmt.euros(kpis.capitalNeed) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.kpis.minBalance', { month: monthOf(kpis.minBalanceMonth) ?? '–' }) }}</dt>
        <dd :class="{ 'fin-negative': kpis.minBalance < 0 }">{{ fmt.euros(kpis.minBalance) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.kpis.endBalance') }}</dt>
        <dd :class="{ 'fin-negative': kpis.endBalance < 0 }">{{ fmt.euros(kpis.endBalance) }}</dd>
      </div>
    </dl>
    <UiAlert
      v-if="kpis.fundingGap > 0"
      variant="warning"
      :title="
        t('finance.kpis.fundingGap', {
          amount: fmt.euros(kpis.fundingGap),
          month: monthOf(kpis.minBalanceMonth),
        })
      "
    >
      <p>{{ t('finance.kpis.fundingGapHint') }}</p>
    </UiAlert>
    <p v-else class="kern-body kern-body--small ui-muted">{{ t('finance.kpis.noGap') }}</p>
  </div>
</template>
