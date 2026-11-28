import type { RequestContext } from '../../../core/server/services/context'
import { logger } from '../../../core/server/utils/logger'

/**
 * Extension point for the semantic search (ADR 0016). The knowledge base
 * owns the vectors and the search; the assistant owns every model call and
 * registers itself here from a Nitro plugin – the knowledge layer never
 * imports the assistant (layer order `knowledge ← assistant`).
 */
export interface QueryVector {
  /** Model that produced the vector; only chunks of the same model are compared. */
  model: string
  vector: number[]
  /** Cosine similarity from which a hit counts as related (per model). */
  minSimilarity: number
  /** The query text left the operator's infrastructure to compute the vector. */
  external: boolean
}

export interface KnowledgeEmbedder {
  /**
   * Vector of a search query for the caller's organization, or `null` when
   * the semantic search is off. Calls a model – never inside a transaction.
   */
  embedQuery(ctx: RequestContext, text: string): Promise<QueryVector | null>
  /** Articles changed (after the commit): bring the vectors up to date. */
  requestIndexing(ctx: RequestContext): Promise<void>
}

let current: KnowledgeEmbedder | null = null

export function registerKnowledgeEmbedder(embedder: KnowledgeEmbedder | null): void {
  current = embedder
}

/** Never fails: without a vector the search falls back to full text. */
export async function embedSearchQuery(
  ctx: RequestContext,
  text: string,
): Promise<QueryVector | null> {
  if (!current || !text.trim()) return null
  try {
    return await current.embedQuery(ctx, text)
  } catch (error) {
    logger.warn('knowledge.search.embedding_failed', {
      organizationId: ctx.organization.id,
      error: error instanceof Error ? error.name : 'unknown',
    })
    return null
  }
}

/** Never fails: a missed run is caught up by the next change or by hand. */
export async function requestKnowledgeIndexing(ctx: RequestContext): Promise<void> {
  if (!current) return
  try {
    await current.requestIndexing(ctx)
  } catch (error) {
    logger.warn('knowledge.index.request_failed', {
      organizationId: ctx.organization.id,
      error: error instanceof Error ? error.name : 'unknown',
    })
  }
}
