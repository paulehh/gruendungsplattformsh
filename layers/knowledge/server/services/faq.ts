import { and, asc, eq, sql } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { FaqEntryDto, FaqListDto } from '../../shared/schemas'
import { escapeLike } from '../../shared/search-terms'
import { knowledgeArticle, knowledgeCategory } from '../db/schema'

/** More entries than a cheat sheet should ever have; the list is not paginated. */
const MAX_ENTRIES = 500

/**
 * The cheat sheet of the advisory team (D9): every article of type `faq`,
 * grouped by category, optionally filtered by a search term in question or
 * answer. Entries are ordinary articles, so the assistant finds them through
 * the knowledge base – for the advisory team only (audience `advisors`).
 */
export async function listFaq(
  db: Tx,
  ctx: RequestContext,
  query: { q?: string },
): Promise<FaqListDto> {
  ctx.authorize('knowledge.faq.read')
  const term = query.q?.trim() || undefined
  const like = term ? `%${escapeLike(term)}%` : undefined
  const match = term
    ? sql`(${knowledgeArticle.search} @@ websearch_to_tsquery('german', ${term}) or ${knowledgeArticle.title} ilike ${like} or ${knowledgeArticle.body} ilike ${like})`
    : undefined

  const rows = await db
    .select({
      id: knowledgeArticle.id,
      slug: knowledgeArticle.slug,
      question: knowledgeArticle.title,
      answer: knowledgeArticle.body,
      status: knowledgeArticle.status,
      categoryId: knowledgeArticle.categoryId,
      categoryName: knowledgeCategory.name,
      updatedAt: knowledgeArticle.updatedAt,
    })
    .from(knowledgeArticle)
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(and(eq(knowledgeArticle.type, 'faq'), match))
    .orderBy(
      sql`${knowledgeCategory.position} asc nulls last`,
      asc(knowledgeCategory.name),
      asc(knowledgeArticle.title),
      asc(knowledgeArticle.id),
    )
    .limit(MAX_ENTRIES)

  const groups: FaqListDto['groups'] = []
  for (const { categoryName, updatedAt, ...row } of rows) {
    let group = groups.at(-1)
    if (!group || group.categoryId !== row.categoryId) {
      group = { categoryId: row.categoryId, categoryName, entries: [] }
      groups.push(group)
    }
    const entry: FaqEntryDto = { ...row, updatedAt: updatedAt.toISOString() }
    group.entries.push(entry)
  }
  return { groups, total: rows.length }
}
