import type { SQL } from 'drizzle-orm'
import { and, asc, desc, eq, inArray, like, or, sql } from 'drizzle-orm'
import type { Queryable, Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { invalid, notFound } from '../../../core/shared/errors'
import { chunkArticle } from '../../shared/chunking'
import type {
  ArticleAudience,
  ArticleCreateData,
  ArticleDetailDto,
  ArticleLinkDto,
  ArticleListDto,
  ArticleListItemDto,
  ArticleListQuery,
  ArticleSource,
  ArticleStatus,
  ArticleType,
  ArticleUpdateData,
} from '../../shared/schemas'
import { audienceForType, HIGHLIGHT_END, HIGHLIGHT_START } from '../../shared/schemas'
import { escapeLike } from '../../shared/search-terms'
import { nextFreeSlug, slugify } from '../../shared/slug'
import { markdownToPlain, truncate } from '../../shared/text'
import {
  knowledgeArticle,
  knowledgeArticleLink,
  knowledgeCategory,
  knowledgeChunk,
} from '../db/schema'
import type { QueryVector } from './embedder'
// Function-level cycle with search.ts (both only call each other at run time).
import { semanticArticles } from './search'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EXCERPT_LENGTH = 240

/** ts_headline options; the markers are private-use characters, not HTML. */
const HEADLINE_OPTIONS = `StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_END}, MaxWords=40, MinWords=18, MaxFragments=2, FragmentDelimiter=" … "`

/**
 * Who may see which articles – THE visibility rule of the knowledge base.
 * The advisory team sees everything. Everyone else (founders) only sees
 * published articles whose audience is `all`. `undefined` = no restriction.
 */
export function articleVisibility(
  ctx: RequestContext,
  options: { forFounders?: boolean } = {},
): SQL | undefined {
  if (!options.forFounders && ctx.canAccess('knowledge.article.manage')) return undefined
  return and(eq(knowledgeArticle.status, 'published'), eq(knowledgeArticle.audience, 'all'))
}

/** Condition for content that may be handed to retrieval (RAG, suggestions). */
export function publishedOnly(): SQL {
  return eq(knowledgeArticle.status, 'published')
}

const listColumns = {
  id: knowledgeArticle.id,
  slug: knowledgeArticle.slug,
  title: knowledgeArticle.title,
  summary: knowledgeArticle.summary,
  type: knowledgeArticle.type,
  status: knowledgeArticle.status,
  audience: knowledgeArticle.audience,
  tags: knowledgeArticle.tags,
  categoryId: knowledgeArticle.categoryId,
  categoryName: knowledgeCategory.name,
  updatedAt: knowledgeArticle.updatedAt,
}

async function loadLinks(
  db: Queryable,
  articleIds: string[],
): Promise<Map<string, ArticleLinkDto[]>> {
  const byArticle = new Map<string, ArticleLinkDto[]>()
  if (articleIds.length === 0) return byArticle
  const rows = await db
    .select({
      articleId: knowledgeArticleLink.articleId,
      dimensionKey: knowledgeArticleLink.dimensionKey,
      levelMin: knowledgeArticleLink.levelMin,
      levelMax: knowledgeArticleLink.levelMax,
    })
    .from(knowledgeArticleLink)
    .where(inArray(knowledgeArticleLink.articleId, articleIds))
    .orderBy(asc(knowledgeArticleLink.dimensionKey), asc(knowledgeArticleLink.levelMin))
  for (const { articleId, ...link } of rows) {
    byArticle.set(articleId, [...(byArticle.get(articleId) ?? []), link])
  }
  return byArticle
}

/** Short plain-text teaser: the summary, or the beginning of the body. */
export function defaultExcerpt(summary: string, body: string): string {
  return truncate(summary || markdownToPlain(body), EXCERPT_LENGTH)
}

/** Weight of the vector similarity next to ts_rank (0…1) and the title bonus (0.5). */
const SEMANTIC_WEIGHT = 0.5
const SEMANTIC_CANDIDATES = 25

export async function listArticles(
  db: Tx,
  ctx: RequestContext,
  query: ArticleListQuery,
  options: {
    /** Vector of `query.q` (computed outside the transaction): adds hits with similar meaning. */
    queryVector?: QueryVector | null
  } = {},
): Promise<ArticleListDto> {
  ctx.authorize('knowledge.article.read')
  const canManage = ctx.canAccess('knowledge.article.manage')
  const term = query.q?.trim() || undefined

  // Full-text match (all terms, German stemming) or a literal hit in the
  // title, so that typing part of a word still finds something.
  const tsQuery = term ? sql`websearch_to_tsquery('german', ${term})` : undefined
  const titleMatch = term
    ? sql`${knowledgeArticle.title} ilike ${`%${escapeLike(term)}%`}`
    : undefined
  const textMatch = term
    ? sql`(${knowledgeArticle.search} @@ ${tsQuery} or ${titleMatch})`
    : undefined

  // Similar meaning: best chunk per article above the model's threshold,
  // scaled to 0…1 relative to the best hit (as in fuseRankings).
  const semantic =
    term && options.queryVector
      ? await semanticArticles(db, ctx, options.queryVector, {
          limit: SEMANTIC_CANDIDATES,
          published: false,
        })
      : []
  const threshold = options.queryVector?.minSimilarity ?? 0
  const best = Math.max(0, ...semantic.map((hit) => hit.similarity - threshold))
  const semanticScore = new Map(
    semantic.map((hit) => [
      hit.articleId,
      {
        score: best > 0 ? Math.max(0, hit.similarity - threshold) / best : 1,
        content: hit.content,
      },
    ]),
  )
  const semanticRank = semantic.length
    ? sql`(case ${knowledgeArticle.id} ${sql.join(
        semantic.map(
          (hit) =>
            sql`when ${hit.articleId}::uuid then ${semanticScore.get(hit.articleId)!.score}::real`,
        ),
        sql` `,
      )} else 0 end)`
    : sql`0`

  const where = and(
    articleVisibility(ctx),
    term
      ? semantic.length
        ? or(
            textMatch,
            inArray(
              knowledgeArticle.id,
              semantic.map((hit) => hit.articleId),
            ),
          )
        : textMatch
      : undefined,
    query.categoryId ? eq(knowledgeArticle.categoryId, query.categoryId) : undefined,
    query.tag ? sql`${query.tag} = any(${knowledgeArticle.tags})` : undefined,
    query.type ? eq(knowledgeArticle.type, query.type) : undefined,
    // Founders only ever see published articles; the filter is for editors.
    query.status && canManage ? eq(knowledgeArticle.status, query.status) : undefined,
  )

  const [count] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(knowledgeArticle)
    .where(where)

  const rows = await db
    .select({
      ...listColumns,
      body: knowledgeArticle.body,
      headline: term
        ? sql<string>`ts_headline('german', ${knowledgeArticle.summary} || ' ' || ${knowledgeArticle.body}, ${tsQuery}, ${HEADLINE_OPTIONS})`
        : sql<string>`''`,
      textMatch: textMatch ? sql<boolean>`${textMatch}` : sql<boolean>`false`,
    })
    .from(knowledgeArticle)
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(where)
    .orderBy(
      ...(term
        ? [
            desc(
              sql`ts_rank(${knowledgeArticle.search}, ${tsQuery}) + case when ${titleMatch} then 0.5 else 0 end + ${semanticRank} * ${SEMANTIC_WEIGHT}::real`,
            ),
          ]
        : [desc(knowledgeArticle.updatedAt)]),
      asc(knowledgeArticle.title),
    )
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)

  const links = await loadLinks(
    db,
    rows.map((row) => row.id),
  )

  const items: ArticleListItemDto[] = rows.map(
    ({ body, headline, textMatch: byText, updatedAt, ...row }) => {
      const meaning = semanticScore.get(row.id)
      return {
        ...row,
        // Without a marker the headline is just the start of the text – prefer the summary then.
        excerpt: headline.includes(HIGHLIGHT_START)
          ? markdownToPlain(headline)
          : meaning && !byText
            ? truncate(markdownToPlain(meaning.content), EXCERPT_LENGTH)
            : defaultExcerpt(row.summary, body),
        links: links.get(row.id) ?? [],
        updatedAt: updatedAt.toISOString(),
        ...(term ? { match: byText ? (meaning ? 'both' : 'text') : 'meaning' } : {}),
      } satisfies ArticleListItemDto
    },
  )

  return {
    items,
    total: count?.total ?? 0,
    page: query.page,
    pageSize: query.pageSize,
    semantic: term && options.queryVector ? { external: options.queryVector.external } : null,
  }
}

/**
 * Loads one article by slug or id. Articles the caller may not see answer
 * 404 – a draft's existence is not revealed.
 */
export async function getArticle(
  db: Tx,
  ctx: RequestContext,
  ref: string,
): Promise<ArticleDetailDto> {
  ctx.authorize('knowledge.article.read')
  const [row] = await db
    .select({
      ...listColumns,
      body: knowledgeArticle.body,
      url: knowledgeArticle.url,
      source: knowledgeArticle.source,
      externalId: knowledgeArticle.externalId,
      createdAt: knowledgeArticle.createdAt,
    })
    .from(knowledgeArticle)
    .leftJoin(knowledgeCategory, eq(knowledgeCategory.id, knowledgeArticle.categoryId))
    .where(
      and(
        UUID.test(ref) ? eq(knowledgeArticle.id, ref) : eq(knowledgeArticle.slug, ref),
        articleVisibility(ctx),
      ),
    )
  if (!row) throw notFound('article_not_found')

  const links = await loadLinks(db, [row.id])
  return {
    ...row,
    excerpt: defaultExcerpt(row.summary, row.body),
    links: links.get(row.id) ?? [],
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }
}

// --- writing -------------------------------------------------------------------

/** (Re)builds the retrieval chunks of an article. Call after every content change. */
export async function rebuildChunks(
  db: Queryable,
  article: { organizationId: string; id: string; title: string; summary: string; body: string },
): Promise<number> {
  await db.delete(knowledgeChunk).where(eq(knowledgeChunk.articleId, article.id))
  // The summary is part of the retrievable text; articles without any text
  // (plain links) stay findable through their title.
  const text = [article.summary, article.body].filter(Boolean).join('\n\n') || article.title
  const chunks = chunkArticle(article.title, text)
  if (chunks.length === 0) return 0
  await db.insert(knowledgeChunk).values(
    chunks.map((chunk) => ({
      organizationId: article.organizationId,
      articleId: article.id,
      position: chunk.position,
      heading: chunk.heading,
      content: chunk.content,
    })),
  )
  return chunks.length
}

export async function replaceLinks(
  db: Queryable,
  organizationId: string,
  articleId: string,
  links: readonly ArticleLinkDto[],
): Promise<void> {
  await db.delete(knowledgeArticleLink).where(eq(knowledgeArticleLink.articleId, articleId))
  if (links.length === 0) return
  await db.insert(knowledgeArticleLink).values(
    links.map((link) => ({
      organizationId,
      articleId,
      dimensionKey: link.dimensionKey,
      levelMin: link.levelMin,
      levelMax: link.levelMax,
    })),
  )
}

export interface ArticleRecord {
  organizationId: string
  title: string
  slug: string
  categoryId: string | null
  type: ArticleType
  summary: string
  body: string
  url: string | null
  tags: string[]
  status: ArticleStatus
  audience: ArticleAudience
  source: ArticleSource
  externalId?: string | null
  userId?: string | null
  links: readonly ArticleLinkDto[]
}

/**
 * Low-level insert of an article with links and chunks. No permission check –
 * callers are `createArticle`, the import and the seed.
 */
export async function insertArticleRecord(db: Queryable, record: ArticleRecord): Promise<string> {
  const { links, userId, ...values } = record
  const [created] = await db
    .insert(knowledgeArticle)
    .values({ ...values, createdBy: userId, updatedBy: userId })
    .returning({ id: knowledgeArticle.id })
  const articleId = created!.id
  await replaceLinks(db, record.organizationId, articleId, links)
  await rebuildChunks(db, { ...record, id: articleId })
  return articleId
}

/** Slugs of the organization that start with `base` (RLS limits this to the tenant). */
export async function takenSlugs(db: Queryable, base: string): Promise<Set<string>> {
  const rows = await db
    .select({ slug: knowledgeArticle.slug })
    .from(knowledgeArticle)
    .where(
      or(eq(knowledgeArticle.slug, base), like(knowledgeArticle.slug, `${escapeLike(base)}-%`)),
    )
  return new Set(rows.map((row) => row.slug))
}

async function assertCategory(db: Tx, categoryId: string | null | undefined): Promise<void> {
  if (!categoryId) return
  // Loaded under RLS: a category of another organization does not exist here.
  const [found] = await db
    .select({ id: knowledgeCategory.id })
    .from(knowledgeCategory)
    .where(eq(knowledgeCategory.id, categoryId))
  if (!found) throw notFound('category_not_found')
}

export async function createArticle(
  db: Tx,
  ctx: RequestContext,
  input: ArticleCreateData,
): Promise<ArticleDetailDto> {
  ctx.authorize('knowledge.article.manage')
  await assertCategory(db, input.categoryId)
  if (input.type === 'link' && !input.url) throw invalid('url_required')

  const base = slugify(input.title)
  const articleId = await insertArticleRecord(db, {
    ...input,
    audience: audienceForType(input.type, input.audience),
    organizationId: ctx.organization.id,
    slug: nextFreeSlug(base, await takenSlugs(db, base)),
    source: 'manual',
    userId: ctx.user.id,
  })
  return getArticle(db, ctx, articleId)
}

/** Updates an article. The slug stays stable so that existing links keep working. */
export async function updateArticle(
  db: Tx,
  ctx: RequestContext,
  articleId: string,
  input: ArticleUpdateData,
): Promise<ArticleDetailDto> {
  ctx.authorize('knowledge.article.manage')
  const [current] = await db
    .select({
      id: knowledgeArticle.id,
      title: knowledgeArticle.title,
      summary: knowledgeArticle.summary,
      body: knowledgeArticle.body,
      type: knowledgeArticle.type,
      url: knowledgeArticle.url,
    })
    .from(knowledgeArticle)
    .where(eq(knowledgeArticle.id, articleId))
  if (!current) throw notFound('article_not_found')
  await assertCategory(db, input.categoryId)

  const type = input.type ?? current.type
  const url = input.url === undefined ? current.url : input.url
  if (type === 'link' && !url) throw invalid('url_required')

  const { links, ...patch } = input
  // Cheat sheet entries (D9) stay with the advisory team.
  if (type === 'faq') patch.audience = 'advisors'
  await db
    .update(knowledgeArticle)
    .set({ ...patch, updatedBy: ctx.user.id })
    .where(eq(knowledgeArticle.id, articleId))
  if (links) await replaceLinks(db, ctx.organization.id, articleId, links)

  if (patch.title !== undefined || patch.summary !== undefined || patch.body !== undefined) {
    await rebuildChunks(db, {
      organizationId: ctx.organization.id,
      id: articleId,
      title: patch.title ?? current.title,
      summary: patch.summary ?? current.summary,
      body: patch.body ?? current.body,
    })
  }
  return getArticle(db, ctx, articleId)
}

export async function deleteArticle(db: Tx, ctx: RequestContext, articleId: string): Promise<void> {
  ctx.authorize('knowledge.article.manage')
  const deleted = await db
    .delete(knowledgeArticle)
    .where(eq(knowledgeArticle.id, articleId))
    .returning({ id: knowledgeArticle.id })
  if (deleted.length === 0) throw notFound('article_not_found')
}
