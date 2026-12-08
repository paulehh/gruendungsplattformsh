import type { Tx } from '#layers/core/server/db/client'
import type { RequestContext } from '#layers/core/server/services/context'
import type { ContextItem, DataClass } from '../../shared/data-policy'

/**
 * Registry of searchable sources for the chat (ADR 0013): besides the
 * knowledge base, a module can offer records that match a question – e.g.
 * the funding calls of the news module. The source searches only what `ctx`
 * may read itself (same rule as on the module's own pages); the assistant
 * never reads other modules' tables.
 *
 * Hits are cited like knowledge articles ([1], [2] …) and linked under the
 * answer via `href` (a path of the platform or an `https:` address).
 */
export interface AiSearchHit extends Pick<ContextItem, 'ref' | 'title' | 'text'> {
  href: string
  /** Who besides the caller may see the hit (H18) – the team of the question and/or the advisory team. */
  visibleTo: NonNullable<ContextItem['visibleTo']>
}

export interface AiSearchSource {
  id: string
  /** Module that owns the data; the source is skipped when the module is switched off. */
  moduleId: string
  /** Public information only (`knowledge`) – team data belongs in `registerAiContextSource`. */
  dataClass: Extract<DataClass, 'knowledge'>
  search(
    db: Tx,
    ctx: RequestContext,
    query: { question: string; teamId: string | null; limit: number },
  ): Promise<AiSearchHit[]>
}

const sources = new Map<string, AiSearchSource>()

export function registerAiSearchSource(source: AiSearchSource): void {
  sources.set(source.id, source)
}

export function clearAiSearchSources(): void {
  sources.clear()
}

/** Hits of all registered sources of enabled modules, with the link of each hit. */
export async function searchAiSources(
  db: Tx,
  ctx: RequestContext,
  query: { question: string; teamId: string | null; limit: number },
): Promise<{ items: ContextItem[]; links: Map<string, string> }> {
  const items: ContextItem[] = []
  const links = new Map<string, string>()
  for (const source of sources.values()) {
    if (!ctx.isModuleEnabled(source.moduleId)) continue
    for (const hit of await source.search(db, ctx, query)) {
      items.push({
        ref: hit.ref,
        title: hit.title,
        text: hit.text,
        dataClass: source.dataClass,
        visibleTo: hit.visibleTo,
      })
      links.set(sourceKey(hit.ref), hit.href)
    }
  }
  return { items, links }
}

export function sourceKey(ref: { type: string; id: string }): string {
  return `${ref.type}:${ref.id}`
}
