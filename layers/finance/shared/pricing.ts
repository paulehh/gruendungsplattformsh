import { BP_FULL, applyBp, roundDiv } from './money'

/**
 * Price calculation of a product or service (G1): variable costs per unit,
 * a pricing method and the resulting net and gross price, contribution
 * margin and break-even quantity. Integers only (cents, basis points).
 */

export const PRICING_METHODS = ['markup', 'margin', 'price'] as const
export type PricingMethod = (typeof PRICING_METHODS)[number]

/** German VAT rates in basis points: 0 %, 7 %, 19 %. */
export const VAT_RATES = [0, 700, 1900] as const
export type VatRate = (typeof VAT_RATES)[number]

export interface PriceCalculationInput {
  costItems: ReadonlyArray<{ amountCents: number }>
  method: PricingMethod
  /** Markup on the costs (`markup`) or margin of the net price (`margin`), in basis points. */
  rateBp: number
  /** Net price per unit for the method `price`. */
  priceCents: number | null
  vatBp: number
  /** Fixed costs per month for the break-even quantity; `null` = not given. */
  fixedCostsCents: number | null
}

export interface PriceCalculation {
  /** Sum of the variable costs per unit. */
  unitCostCents: number
  netPriceCents: number
  vatCents: number
  grossPriceCents: number
  /** Contribution margin per unit (Deckungsbeitrag): net price − unit cost. */
  contributionCents: number
  /** Contribution as share of the net price; `null` without a price. */
  marginBp: number | null
  /** Contribution as share of the unit cost; `null` without costs. */
  markupBp: number | null
  /** Units per month that cover the fixed costs; `null` if not computable. */
  breakEvenUnits: number | null
  /** The price does not cover the variable costs. */
  belowCost: boolean
}

export function calculatePrice(input: PriceCalculationInput): PriceCalculation {
  const unitCostCents = input.costItems.reduce((sum, item) => sum + item.amountCents, 0)
  let netPriceCents: number
  if (input.method === 'markup') {
    netPriceCents = roundDiv(unitCostCents * (BP_FULL + input.rateBp), BP_FULL)
  } else if (input.method === 'margin') {
    // A margin of 100 % or more has no finite price; the schema rejects it.
    netPriceCents =
      input.rateBp < BP_FULL ? roundDiv(unitCostCents * BP_FULL, BP_FULL - input.rateBp) : 0
  } else {
    netPriceCents = input.priceCents ?? 0
  }
  const grossPriceCents = netPriceCents + applyBp(netPriceCents, input.vatBp)
  const contributionCents = netPriceCents - unitCostCents
  const fixed = input.fixedCostsCents
  return {
    unitCostCents,
    netPriceCents,
    vatCents: grossPriceCents - netPriceCents,
    grossPriceCents,
    contributionCents,
    marginBp: netPriceCents > 0 ? roundDiv(contributionCents * BP_FULL, netPriceCents) : null,
    markupBp: unitCostCents > 0 ? roundDiv(contributionCents * BP_FULL, unitCostCents) : null,
    breakEvenUnits:
      fixed === null ? null : contributionCents > 0 ? Math.ceil(fixed / contributionCents) : null,
    belowCost: contributionCents < 0,
  }
}
