import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { DimensionHintDto } from '../../shared/types'

/**
 * Extension point of the readiness view: other modules add a short hint to a
 * dimension – e.g. the IP module shows the state of the team's industrial
 * property rights next to the dimension "ip". Each module registers a source
 * from a Nitro plugin; readiness never reads their tables.
 *
 * `load` runs inside the caller's tenant transaction and MUST check the
 * caller's rights itself (return `[]` without the module's read permission).
 */
export interface DimensionHintSource {
  id: string
  /** Module that owns the data; skipped when the module is switched off. */
  moduleId: string
  load(db: Tx, ctx: RequestContext, teamId: string): Promise<DimensionHintDto[]>
}

const sources = new Map<string, DimensionHintSource>()

export function registerDimensionHintSource(source: DimensionHintSource): void {
  sources.set(source.id, source)
}

export async function loadDimensionHints(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<DimensionHintDto[]> {
  const hints: DimensionHintDto[] = []
  for (const source of sources.values()) {
    if (!ctx.isModuleEnabled(source.moduleId)) continue
    hints.push(...(await source.load(db, ctx, teamId)))
  }
  return hints
}
