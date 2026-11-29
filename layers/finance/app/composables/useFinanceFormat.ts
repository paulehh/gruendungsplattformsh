import { financeFormat } from '#layers/finance/shared/format'

/** Formats of the finance module: cents, basis points and plan months (see `shared/format.ts`). */
export function useFinanceFormat() {
  return financeFormat
}
