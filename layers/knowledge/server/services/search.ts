import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { ArticleAudience } from '../../shared/schemas'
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
import type { QueryVector } from './embedder'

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
  /** `advisors`: the article is meant for the advisory team only. */
  audience: ArticleAudience
  /** How the hit was found: matching words, similar meaning (vectors) or both. */
  match: 'text' | 'meaning' | 'both'
}

/** Share of the vector channel in the fused score (the word channel gets the rest). */
const SEMANTIC_SHARE = 0.5
/** Candidates per channel before fusion. */
const CANDIDATES = 20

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
      audience: knowledgeArticle.audience,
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
    match: 'text' as const,
    excerpt: headline.includes(HIGHLIGHT_START)
      ? stripHighlight(markdownToPlain(headline))
      : defaultExcerpt(row.summary, body),
  }))
}

export interface SemanticHit {
  articleId: string
  slug: string
  title: string
  summary: string
  categoryName: string | null
  audience: ArticleAudience
  /** Best matching chunk of the article. */
  content: string
  /** Cosine similarity of that chunk, -1…1. */
  similarity: number
}

/**
 * Nearest chunks by cosine distance, best chunk per article, only hits at or
 * above the model's threshold. Exact search without an ANN index: knowledge
 * bases of one organization are small (ADR 0016). Only chunks embedded by
 * the same model and with the same dimension are compared.
 */
export async function semanticArticles(
  db: Tx,
  ctx: RequestContext,
  queryVector: QueryVector,
  options: { limit: number; published: boolean } & AudienceOption,
): Promise<SemanticHit[]> {
  ctx.authorize('knowledge.article.read')
  const literal = `[${queryVector.vector.join(',')}]`
  const distance: SQL<number> = sql<number>`(${knowledgeChunk.embedding} <=> ${literal}::vector)`

  const best = db
    .selectDistinctOn([knowledgeChunk.articleId], {
      articleId: knowledgeChunk.articleId,
      content: knowledgeChunk.content,
      similarity: sql<number>`1 - ${distance}`.as('similarity'),
      slug: knowledgeArticle.slug,
      title: knowledgeArticle.title,
      summary: knowledgeArticle.summary,
      categoryName: knowledgeCategory.name,
      audience: knowledgeArticle.audience,
    })
    .from(knowledgeChunk)
    .innerJoin(knowledgeArticle, eq(knowledgeArticle.id, knowledgeChunk.articleId))
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(
      and(
        eq(knowledgeChunk.embeddingModel, queryVector.model),
        sql`vector_dims(${knowledgeChunk.embedding}) = ${queryVector.vector.length}`,
        options.published ? publishedOnly() : undefined,
        articleVisibility(ctx, options),
      ),
    )
    .orderBy(knowledgeChunk.articleId, distance, asc(knowledgeChunk.position))
    .as('best')

  const rows = await db
    .select()
    .from(best)
    .where(gte(best.similarity, queryVector.minSimilarity))
    .orderBy(desc(best.similarity), asc(best.title))
    .limit(clampLimit(options.limit, CANDIDATES))
  return rows.map((row) => ({ ...row, similarity: Number(row.similarity) }))
}

/**
 * Relative score fusion of the word-based and the vector-based channel: each
 * channel is scaled to 0…1 relative to its best hit (word score / best word
 * score; similarity above the threshold / best similarity above the
 * threshold) and the two are added with SEMANTIC_SHARE. Scaling instead of
 * plain ranks keeps weak OR matches on common words ("Produkt") from
 * outranking the clearly best vector hit (ADR 0016).
 */
export function fuseRankings(
  lexical: KnowledgeHit[],
  semantic: SemanticHit[],
  minSimilarity: number,
): KnowledgeHit[] {
  const bestWord = Math.max(0, ...lexical.map((hit) => hit.score))
  const bestMeaning = Math.max(0, ...semantic.map((hit) => hit.similarity - minSimilarity))
  const wordScore = (score: number) => (bestWord > 0 ? score / bestWord : 1)
  const meaningScore = (similarity: number) =>
    bestMeaning > 0 ? Math.max(0, similarity - minSimilarity) / bestMeaning : 1

  const fused = new Map<string, KnowledgeHit>()
  for (const hit of lexical) {
    fused.set(hit.articleId, {
      ...hit,
      match: 'text',
      score: (1 - SEMANTIC_SHARE) * wordScore(hit.score),
    })
  }
  for (const hit of semantic) {
    const score = SEMANTIC_SHARE * meaningScore(hit.similarity)
    const existing = fused.get(hit.articleId)
    if (existing) {
      fused.set(hit.articleId, { ...existing, match: 'both', score: existing.score + score })
    } else {
      fused.set(hit.articleId, {
        articleId: hit.articleId,
        slug: hit.slug,
        title: hit.title,
        summary: hit.summary,
        categoryName: hit.categoryName,
        audience: hit.audience,
        excerpt: hit.content,
        match: 'meaning',
        score,
      })
    }
  }
  return [...fused.values()].sort(
    (a, b) => b.score - a.score || a.title.localeCompare(b.title, 'de'),
  )
}

/**
 * RAG retrieval for natural-language questions: OR-combined German lexemes
 * (stop words removed by PostgreSQL), ranked with ts_rank_cd over CHUNKS.
 * `excerpt` is the best matching chunk (max ~1200 chars); at most one hit per
 * article. Only published articles are used. Returns [] when nothing matches.
 *
 * `minScore` (0…1, default 0) drops weak matches – with OR semantics a single
 * shared word is already a match.
 *
 * With a `queryVector` the search is hybrid: the word ranking and the vector
 * ranking (similarity at or above the model's threshold) are fused, so
 * articles that use other words for the same thing are found as well.
 */
export async function retrieveForQuestion(
  db: Tx,
  ctx: RequestContext,
  options: {
    question: string
    limit?: number
    minScore?: number
    /** Vector of the question (computed beforehand, outside the transaction): hybrid search. */
    queryVector?: QueryVector | null
  } & AudienceOption,
): Promise<KnowledgeHit[]> {
  ctx.authorize('knowledge.article.read')
  const limit = clampLimit(options.limit, 5)
  const lexical = await retrieveLexical(db, ctx, {
    ...options,
    limit: options.queryVector ? CANDIDATES : limit,
  })
  if (!options.queryVector) return lexical
  const semantic = await semanticArticles(db, ctx, options.queryVector, {
    limit: CANDIDATES,
    published: true,
    forFounders: options.forFounders,
  })
  return fuseRankings(lexical, semantic, options.queryVector.minSimilarity).slice(0, limit)
}

async function retrieveLexical(
  db: Tx,
  ctx: RequestContext,
  options: { question: string; limit: number; minScore?: number } & AudienceOption,
): Promise<KnowledgeHit[]> {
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
      audience: knowledgeArticle.audience,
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

  return rows.map(({ content, ...row }) => ({
    ...row,
    match: 'text' as const,
    score: Number(row.score),
    excerpt: content,
  }))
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
      audience: knowledgeArticle.audience,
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
    match: 'text' as const,
    excerpt: defaultExcerpt(row.summary, body),
    // A link to exactly this level scores 1, the full range 1–9 scores 1/9.
    score: 1 / (1 + range),
  }))
}
