<script setup lang="ts">
import type { PriceCalculation } from '#layers/finance/shared/pricing'

/** Key figures of a price calculation as a description list. */
const props = defineProps<{ calculation: PriceCalculation; vatBp: number }>()

const { t } = useI18n()
const fmt = useFinanceFormat()

const breakEven = computed(() => {
  const units = props.calculation.breakEvenUnits
  if (units === null) {
    return props.calculation.contributionCents <= 0
      ? t('finance.prices.figures.breakEvenNever')
      : t('finance.prices.figures.breakEvenNoFixed')
  }
  return t('finance.prices.figures.breakEvenUnits', { units: fmt.units(units) }, units)
})
</script>

<template>
  <div class="ui-stack ui-stack--sm">
    <dl class="fin-figures">
      <div>
        <dt>{{ t('finance.prices.figures.unitCost') }}</dt>
        <dd>{{ fmt.cents(calculation.unitCostCents) }}</dd>
      </div>
      <div class="fin-figures__main">
        <dt>{{ t('finance.prices.figures.netPrice') }}</dt>
        <dd>{{ fmt.cents(calculation.netPriceCents) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.prices.figures.vat', { rate: fmt.percent(vatBp) }) }}</dt>
        <dd>{{ fmt.cents(calculation.vatCents) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.prices.figures.grossPrice') }}</dt>
        <dd>{{ fmt.cents(calculation.grossPriceCents) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.prices.figures.contribution') }}</dt>
        <dd>{{ fmt.cents(calculation.contributionCents) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.prices.figures.margin') }}</dt>
        <dd>{{ calculation.marginBp === null ? '–' : fmt.percent(calculation.marginBp) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.prices.figures.markup') }}</dt>
        <dd>{{ calculation.markupBp === null ? '–' : fmt.percent(calculation.markupBp) }}</dd>
      </div>
      <div>
        <dt>{{ t('finance.prices.figures.breakEven') }}</dt>
        <dd>{{ breakEven }}</dd>
      </div>
    </dl>
    <UiAlert
      v-if="calculation.belowCost"
      variant="warning"
      :title="t('finance.prices.figures.belowCost')"
    />
  </div>
</template>
