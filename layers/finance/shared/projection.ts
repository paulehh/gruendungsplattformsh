import type { ProjectionInput } from './plan'
import { calculatePrice } from './pricing'
import type { FinanceTeamDto } from './schemas'

/**
 * Projection input from the API data of a team; `null` while it has no plan.
 * The browser and the export build it the same way.
 */
export function projectionInput(
  data: Pick<FinanceTeamDto, 'plan' | 'lines' | 'priceModels'> | null | undefined,
): ProjectionInput | null {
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
