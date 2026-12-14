import type { FinanceFormat } from '#layers/finance/shared/format'
import { financeFormatFor } from '#layers/finance/shared/format'

/**
 * Formats of the finance module: cents, basis points and plan months (see
 * `shared/format.ts`), in the language of the interface (M7).
 */
export function useFinanceFormat(): FinanceFormat {
  const format = useFormat()
  // Read on every call, so templates re-render when the language changes.
  const current = () => financeFormatFor(format.tag())
  return {
    cents: (value) => current().cents(value),
    euros: (value) => current().euros(value),
    percent: (bp) => current().percent(bp),
    units: (value) => current().units(value),
    month: (monthKey) => current().month(monthKey),
    monthLong: (monthKey) => current().monthLong(monthKey),
  }
}
