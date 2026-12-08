import type { Tx } from '#layers/core/server/db/client'
import type { RequestContext } from '#layers/core/server/services/context'
import type { ConsentArea, ContextItem, DataClass, ShareAudience } from '../../shared/data-policy'

/**
 * Registry of team-related context the assistant may draw on. Each module
 * registers its own source (see server/plugins of readiness and assistant);
 * the assistant never reads other modules' tables.
 *
 * `load` runs inside the caller's tenant transaction and MUST go through the
 * module's own services with the caller's `ctx`, so the assistant can never
 * see more than the user it acts for.
 *
 * `visibleTo` says who besides the caller may see the loaded records (H18,
 * ADR 0026): the team (`team`) and/or the advisory team (`advisory`). A record
 * that only some may see sets its own `visibleTo`. It decides whether a
 * conversation can be shared and what the assistant may use while it is.
 */
export interface AiContextSource {
  id: string
  /** Module that owns the data; the source is skipped when the module is switched off. */
  moduleId: string
  area: ConsentArea
  dataClass: DataClass
  /** Who besides the caller may see the records, unless a record says otherwise. */
  visibleTo: readonly ShareAudience[]
  load(
    db: Tx,
    ctx: RequestContext,
    teamId: string,
  ): Promise<Array<Pick<ContextItem, 'ref' | 'title' | 'text' | 'visibleTo'>>>
}

const sources = new Map<string, AiContextSource>()

export function registerAiContextSource(source: AiContextSource): void {
  sources.set(source.id, source)
}

export function listAiContextSources(): AiContextSource[] {
  return [...sources.values()]
}

/** Loads the context of one team from all registered sources of enabled modules. */
export async function loadTeamContext(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<ContextItem[]> {
  const items: ContextItem[] = []
  for (const source of listAiContextSources()) {
    if (!ctx.isModuleEnabled(source.moduleId)) continue
    const loaded = await source.load(db, ctx, teamId)
    items.push(
      ...loaded.map((entry) => ({
        ...entry,
        teamId,
        area: source.area,
        dataClass: source.dataClass,
        visibleTo: entry.visibleTo ?? source.visibleTo,
      })),
    )
  }
  return items
}
