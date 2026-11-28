import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { HIGHLIGHT_END, HIGHLIGHT_START } from '../../shared/schemas'
import { questionToOrQuery } from '../../shared/search-terms'
import { markdownToPlain, stripHighlight } from '../../shared/text'
import {
  knowledgeArticle,
  knowledgeArticleLink,
  knowledgeCategory,
  knowledgeChunk,
} from '../db/schema'
import { articleVisibility, defaultExcerpt, publishedOnly } from './articles'

/**
 * Search and retrieval over the knowledge base. This is the interface other
 * modules use (readiness suggestions, AI assistant) – they never query the
 * knowledge tables directly.
 *
 * All text search runs in PostgreSQL with the `german` configuration; user
 * input only ever reaches SQL as a bound parameter.
 */

export interface KnowledgeHit {
  articleId: string
  slug: string
  title: string
  summary: string
  /** Plain text, no markup. */
  excerpt: string
  /** Relevance, higher is better. Only comparable within one result list. */
  score: number
  categoryName: string | null
}

export interface AudienceOption {
  /**
   * Restrict to what founders may see, whoever is asking. Set this when the
   * result will be shown to a founding team (e.g. suggestions an advisor
   * releases to a team) so that no advisors-only source leaks or dead-links.
   */
  forFounders?: boolean
}

const MAX_LIMIT = 25
const clampLimit = (limit: number | undefined, fallback: number) =>
  Math.min(Math.max(1, Math.trunc(limit ?? fallback)), MAX_LIMIT)

const HEADLINE_OPTIONS = `StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_END}, MaxWords=40, MinWords=18, MaxFragments=2, FragmentDelimiter=" … "`

/** UI search: all terms must match (websearch syntax), ranked. */
export async function searchKnowledge(
  db: Tx,
  ctx: RequestContext,
  options: { query: string; limit?: number } & AudienceOption,
): Promise<KnowledgeHit[]> {
  ctx.authorize('knowledge.article.read')
  const term = options.query.trim()
  if (!term) return []

  const tsQuery = sql`websearch_to_tsquery('german', ${term})`
  const score = sql<number>`ts_rank(${knowledgeArticle.search}, ${tsQuery})`
  const rows = await db
    .select({
      articleId: knowledgeArticle.id,
      slug: knowledgeArticle.slug,
      title: knowledgeArticle.title,
      summary: knowledgeArticle.summary,
      body: knowledgeArticle.body,
      categoryName: knowledgeCategory.name,
      score,
      headline: sql<string>`ts_headline('german', ${knowledgeArticle.summary} || ' ' || ${knowledgeArticle.body}, ${tsQuery}, ${HEADLINE_OPTIONS})`,
    })
    .from(knowledgeArticle)
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(and(sql`${knowledgeArticle.search} @@ ${tsQuery}`, articleVisibility(ctx, options)))
    .orderBy(desc(score), asc(knowledgeArticle.title))
    .limit(clampLimit(options.limit, 10))

  return rows.map(({ body, headline, ...row }) => ({
    ...row,
    excerpt: headline.includes(HIGHLIGHT_START)
      ? stripHighlight(markdownToPlain(headline))
      : defaultExcerpt(row.summary, body),
  }))
}

/**
 * RAG retrieval for natural-language questions: OR-combined German lexemes
 * (stop words removed by PostgreSQL), ranked with ts_rank_cd over CHUNKS.
 * `excerpt` is the best matching chunk (max ~1200 chars); at most one hit per
 * article. Only published articles are used. Returns [] when nothing matches.
 *
 * `minScore` (0…1, default 0) drops weak matches – with OR semantics a single
 * shared word is already a match.
 */
export async function retrieveForQuestion(
  db: Tx,
  ctx: RequestContext,
  options: { question: string; limit?: number; minScore?: number } & AudienceOption,
): Promise<KnowledgeHit[]> {
  ctx.authorize('knowledge.article.read')
  const orQuery = questionToOrQuery(options.question)
  if (!orQuery) return []

  const tsQuery = sql`websearch_to_tsquery('german', ${orQuery})`
  // Normalization 32 maps the rank to 0…1 (rank / (rank + 1)).
  const score = sql<number>`ts_rank_cd(${knowledgeChunk.search}, ${tsQuery}, 32)`

  // Best chunk per article first, then the best articles overall.
  const best = db
    .selectDistinctOn([knowledgeChunk.articleId], {
      articleId: knowledgeChunk.articleId,
      content: knowledgeChunk.content,
      score: score.as('score'),
      slug: knowledgeArticle.slug,
      title: knowledgeArticle.title,
      summary: knowledgeArticle.summary,
      categoryName: knowledgeCategory.name,
    })
    .from(knowledgeChunk)
    .innerJoin(knowledgeArticle, eq(knowledgeArticle.id, knowledgeChunk.articleId))
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(
      and(
        sql`${knowledgeChunk.search} @@ ${tsQuery}`,
        publishedOnly(),
        articleVisibility(ctx, options),
      ),
    )
    .orderBy(knowledgeChunk.articleId, desc(score), asc(knowledgeChunk.position))
    .as('best')

  const rows = await db
    .select()
    .from(best)
    .where(options.minScore ? gte(best.score, options.minScore) : undefined)
    .orderBy(desc(best.score), asc(best.title))
    .limit(clampLimit(options.limit, 5))

  return rows.map(({ content, ...row }) => ({ ...row, score: Number(row.score), excerpt: content }))
}

/**
 * Articles linked to a readiness dimension whose level range contains
 * `level`, most specific range first. Only published articles.
 */
export async function findArticlesForReadiness(
  db: Tx,
  ctx: RequestContext,
  options: { dimensionKey: string; level: number; limit?: number } & AudienceOption,
): Promise<KnowledgeHit[]> {
  ctx.authorize('knowledge.article.read')
  const span = sql<number>`min(${knowledgeArticleLink.levelMax} - ${knowledgeArticleLink.levelMin})::int`

  const rows = await db
    .select({
      articleId: knowledgeArticle.id,
      slug: knowledgeArticle.slug,
      title: knowledgeArticle.title,
      summary: knowledgeArticle.summary,
      body: knowledgeArticle.body,
      categoryName: knowledgeCategory.name,
      span,
    })
    .from(knowledgeArticleLink)
    .innerJoin(knowledgeArticle, eq(knowledgeArticle.id, knowledgeArticleLink.articleId))
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(
      and(
        eq(knowledgeArticleLink.dimensionKey, options.dimensionKey),
        lte(knowledgeArticleLink.levelMin, options.level),
        gte(knowledgeArticleLink.levelMax, options.level),
        publishedOnly(),
        articleVisibility(ctx, options),
      ),
    )
    .groupBy(knowledgeArticle.id, knowledgeCategory.name)
    .orderBy(asc(span), asc(knowledgeArticle.title))
    .limit(clampLimit(options.limit, 5))

  return rows.map(({ body, span: range, ...row }) => ({
    ...row,
    excerpt: defaultExcerpt(row.summary, body),
    // A link to exactly this level scores 1, the full range 1–9 scores 1/9.
    score: 1 / (1 + range),
  }))
}
