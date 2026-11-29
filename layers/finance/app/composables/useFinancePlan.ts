import type { Ref } from 'vue'
import type {
  LineSource,
  PlanProjection,
  ProjectionInput,
  ScenarioKey,
} from '#layers/finance/shared/plan'
import { projectScenarios } from '#layers/finance/shared/plan'
import { calculatePrice } from '#layers/finance/shared/pricing'
import type { FinanceLineDto, FinanceTeamDto } from '#layers/finance/shared/schemas'

/** Projection input from the API data; `null` while the team has no plan. */
export function projectionInput(data: FinanceTeamDto | null | undefined): ProjectionInput | null {
  if (!data?.plan) return null
  return {
    settings: data.plan,
    scenarios: data.plan.scenarios,
    lines: data.lines,
    unitAmounts: new Map(
      data.priceModels.map((model) => {
        const calculation = calculatePrice(model)
        return [
          model.id,
          { priceCents: calculation.netPriceCents, unitCostCents: calculation.unitCostCents },
        ]
      }),
    ),
  }
}

/** All three scenarios of a team's plan, computed in the browser (same code as the export). */
export function useFinanceProjection(data: Ref<FinanceTeamDto | null | undefined>) {
  const input = computed(() => projectionInput(data.value))
  const scenarios = computed<Record<ScenarioKey, PlanProjection> | null>(() =>
    input.value ? projectScenarios(input.value) : null,
  )
  return { input, scenarios }
}

/** Human description of how a line's monthly values come about. */
export function useLineDescription() {
  const { t } = useI18n()
  const fmt = useFinanceFormat()

  function growth(source: { growthBp: number; growthPer: 'month' | 'year' }) {
    if (!source.growthBp) return ''
    return t(`finance.lines.describe.growth.${source.growthPer}`, {
      rate: `${source.growthBp > 0 ? '+' : ''}${fmt.percent(source.growthBp)}`,
    })
  }
  function range(source: { from: number; to: number | null }, months: string[]) {
    const from = months[source.from]
    const to = source.to === null ? null : months[source.to]
    if (!from) return ''
    return to
      ? t('finance.lines.describe.fromTo', { from: fmt.month(from), to: fmt.month(to) })
      : t('finance.lines.describe.from', { from: fmt.month(from) })
  }

  return (
    line: Pick<FinanceLineDto, 'source' | 'priceModelId'>,
    months: string[],
    priceModels: FinanceTeamDto['priceModels'],
  ): string => {
    const source: LineSource = line.source
    switch (source.type) {
      case 'recurring':
        return [
          t(`finance.lines.describe.recurring.${source.interval}`, {
            amount: fmt.cents(source.amountCents),
          }),
          range(source, months),
          growth(source),
        ]
          .filter(Boolean)
          .join(', ')
      case 'once':
        return t('finance.lines.describe.once', {
          amount: fmt.cents(source.amountCents),
          month: months[source.month] ? fmt.month(months[source.month]!) : '–',
        })
      case 'manual':
        return t('finance.lines.describe.manual')
      case 'units': {
        const model = priceModels.find((entry) => entry.id === line.priceModelId)
        return [
          t('finance.lines.describe.units', {
            units: fmt.units(source.units),
            unit: model?.unit || t('finance.lines.describe.unitFallback'),
            model: model?.name ?? '–',
          }),
          range(source, months),
          growth(source),
        ]
          .filter(Boolean)
          .join(', ')
      }
    }
  }
}
