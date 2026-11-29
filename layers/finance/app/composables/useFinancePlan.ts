import type { Ref } from 'vue'
import { describeLine } from '#layers/finance/shared/describe'
import type { PlanProjection, ScenarioKey } from '#layers/finance/shared/plan'
import { projectScenarios } from '#layers/finance/shared/plan'
import { projectionInput } from '#layers/finance/shared/projection'
import type { FinanceLineDto, FinanceTeamDto } from '#layers/finance/shared/schemas'

/** All three scenarios of a team's plan, computed in the browser (same code as the export). */
export function useFinanceProjection(data: Ref<FinanceTeamDto | null | undefined>) {
  const input = computed(() => projectionInput(data.value))
  const scenarios = computed<Record<ScenarioKey, PlanProjection> | null>(() =>
    input.value ? projectScenarios(input.value) : null,
  )
  return { input, scenarios }
}

/** Human description of how a line's monthly values come about (see `shared/describe.ts`). */
export function useLineDescription() {
  const { t } = useI18n()
  const fmt = useFinanceFormat()
  const translate = (key: string, params?: Record<string, string | number>) =>
    t(`finance.lines.describe.${key}`, params ?? {})
  return (
    line: Pick<FinanceLineDto, 'source' | 'priceModelId'>,
    months: string[],
    priceModels: FinanceTeamDto['priceModels'],
  ): string => describeLine(line, months, priceModels, translate, fmt)
}
