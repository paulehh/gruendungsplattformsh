import { and, asc, count, eq, isNotNull, or, isNull, ne, sql } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { invalid } from '../../../core/shared/errors'
import { knowledgeChunk } from '../db/schema'

/**
 * Vectors of the retrieval chunks (ADR 0016). The assistant computes them
 * through its gateway and stores them here; reading every chunk – drafts and
 * advisors-only articles included – needs the editor right.
 */

export interface ChunkToEmbed {
  id: string
  /** Heading and content, as sent to the embedding model. */
  text: string
}

/** Chunks without a vector of `model` (new, changed or embedded by another model). */
export async function listChunksToEmbed(
  db: Tx,
  ctx: RequestContext,
  model: string,
  limit: number,
): Promise<ChunkToEmbed[]> {
  ctx.authorize('knowledge.article.manage')
  const rows = await db
    .select({
      id: knowledgeChunk.id,
      heading: knowledgeChunk.heading,
      content: knowledgeChunk.content,
    })
    .from(knowledgeChunk)
    .where(or(isNull(knowledgeChunk.embeddingModel), ne(knowledgeChunk.embeddingModel, model)))
    .orderBy(asc(knowledgeChunk.createdAt), asc(knowledgeChunk.id))
    .limit(limit)
  return rows.map((row) => ({
    id: row.id,
    text: row.heading ? `${row.heading}\n\n${row.content}` : row.content,
  }))
}

/**
 * Stores vectors in one statement. Chunks rebuilt in the meantime have new
 * ids, so a late vector never lands on changed content.
 */
export async function storeChunkEmbeddings(
  db: Tx,
  ctx: RequestContext,
  model: string,
  entries: Array<{ id: string; vector: number[] }>,
): Promise<number> {
  ctx.authorize('knowledge.article.manage')
  if (entries.length === 0) return 0
  if (!entries.every((entry) => entry.vector.length > 0 && entry.vector.every(Number.isFinite))) {
    throw invalid('embedding_invalid')
  }
  const values = sql.join(
    entries.map((entry) => sql`(${entry.id}::uuid, ${`[${entry.vector.join(',')}]`}::vector)`),
    sql`, `,
  )
  const result = await db.execute(
    sql`update ${knowledgeChunk} set embedding = v.embedding, embedding_model = ${model} from (values ${values}) as v(id, embedding) where ${knowledgeChunk.id} = v.id`,
  )
  return result.rowCount ?? 0
}

export interface EmbeddingCoverage {
  total: number
  embedded: number
}

/** How many chunks already have a vector of `model`. */
export async function embeddingCoverage(
  db: Tx,
  ctx: RequestContext,
  model: string | null,
): Promise<EmbeddingCoverage> {
  ctx.authorize('knowledge.article.manage')
  const [row] = await db
    .select({
      total: count(),
      embedded: model
        ? sql<number>`count(*) filter (where ${and(isNotNull(knowledgeChunk.embedding), eq(knowledgeChunk.embeddingModel, model))})::int`
        : sql<number>`0`,
    })
    .from(knowledgeChunk)
  return { total: Number(row?.total ?? 0), embedded: Number(row?.embedded ?? 0) }
}
