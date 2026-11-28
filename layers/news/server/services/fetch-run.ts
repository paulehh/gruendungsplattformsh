import { and, asc, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import type { AiProvider } from '../../../assistant/server/providers/types'
import type { Database } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { organizationModule } from '../../../core/server/db/schema'
import type { Env } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContextForUser } from '../../../core/server/services/context'
import { DomainError } from '../../../core/shared/errors'
import type { ModuleDefinition } from '../../../core/shared/modules'
import { resolveEnabledModules } from '../../../core/shared/modules'
import { suggestDeadline } from '../../shared/deadline'
import { newsItem, newsSource } from '../db/schema'
import type { FeedEntry } from './feed'
import { FEED_ENTRY_LIMIT, parseFeed } from './feed'
import type { Fetcher } from './fetcher'
import { FetchError } from './fetcher'
import { extractLinks } from './html'
import { readPage, summarizeNews } from './summary'

/** One run per organization (policy `stately`, singleton key = organization id). */
export const NEWS_FETCH_JOB = 'news.fetch'
/** Cron job that queues `news.fetch` for every organization. */
export const NEWS_SCHEDULE_JOB = 'news.schedule'

export interface NewsFetchJob {
  organizationId: string
}

/** Feed entries older than this are not taken over (first fetch of a long feed). */
const MAX_AGE_DAYS = 90
/** Links of a web page remembered at most (newest first). */
const KNOWN_LINKS_MAX = 2000
/** Items summarized per run at most; the rest waits for the next run. */
const SUMMARY_LIMIT = 10
/** Items without summary are picked up for this long. */
const SUMMARY_WINDOW_DAYS = 7

export interface NewsFetchOptions {
  db: Database
  modules: readonly ModuleDefinition[]
  env: Env
  organizationId: string
  fetcher: Fetcher
  /** `YYYY-MM-DD`: deadlines before this day are not suggested. */
  today: string
  /** Only these sources (tests); default: every active source. */
  sourceIds?: string[]
  /** Test seam for the summaries. */
  provider?: AiProvider
  summaryLimit?: number
  log?(event: string, data: Record<string, unknown>): void
}

export interface NewsFetchResult {
  sources: number
  failed: number
  newItems: number
  summarized: number
}

type SourceRow = typeof newsSource.$inferSelect

/** What a source delivers now, and the links to remember (web pages). */
function entriesOf(
  source: SourceRow,
  body: string,
  url: string,
  now: Date,
): { entries: FeedEntry[]; knownLinks: string[] } {
  if (source.kind === 'rss') {
    const oldest = now.getTime() - MAX_AGE_DAYS * 86_400_000
    return {
      entries: parseFeed(body, url).filter(
        (entry) => !entry.publishedAt || entry.publishedAt.getTime() >= oldest,
      ),
      knownLinks: source.knownLinks,
    }
  }
  const filter = source.linkFilter.toLowerCase()
  const links = extractLinks(body, url).filter(
    (link) => !filter || link.url.toLowerCase().includes(filter),
  )
  const current = new Set(links.map((link) => link.url))
  const known = new Set(source.knownLinks)
  // The first fetch only records what is there: news are links added later.
  const entries =
    source.knownLinks.length === 0
      ? []
      : links
          .filter((link) => !known.has(link.url))
          .slice(0, FEED_ENTRY_LIMIT)
          .map((link) => ({ title: link.text, url: link.url, excerpt: '', publishedAt: null }))
  return {
    entries,
    knownLinks: [...current, ...source.knownLinks.filter((link) => !current.has(link))].slice(
      0,
      KNOWN_LINKS_MAX,
    ),
  }
}

/**
 * Fetches the active sources of one organization (ADR 0019), stores new
 * items with a suggested deadline and summarizes them in the name of the
 * person who created the source. Network and model calls run outside any
 * transaction; each source is saved in its own short one.
 */
export async function runNewsFetch(options: NewsFetchOptions): Promise<NewsFetchResult> {
  const { db, organizationId } = options
  const log = options.log ?? (() => {})
  const scope = { organizationId, userId: null }
  const result: NewsFetchResult = { sources: 0, failed: 0, newItems: 0, summarized: 0 }

  const sources = await withTenant(db, scope, async (tx) => {
    const flags = await tx
      .select({ moduleId: organizationModule.moduleId, enabled: organizationModule.enabled })
      .from(organizationModule)
    if (!resolveEnabledModules(options.modules, flags).includes('news')) return []
    return tx
      .select()
      .from(newsSource)
      .where(
        and(
          eq(newsSource.active, true),
          options.sourceIds ? inArray(newsSource.id, options.sourceIds) : undefined,
        ),
      )
      .orderBy(asc(newsSource.createdAt), asc(newsSource.id))
  })

  for (const source of sources) {
    result.sources += 1
    const now = new Date()
    try {
      const response = await options.fetcher(source.url, {
        accept: source.kind === 'rss' ? 'feed' : 'html',
        etag: source.etag,
        lastModified: source.lastModified,
      })
      const { entries, knownLinks } =
        response.status === 304
          ? { entries: [], knownLinks: source.knownLinks }
          : entriesOf(source, response.body, response.url, now)
      result.newItems += await withTenant(db, scope, async (tx) => {
        const inserted = entries.length
          ? await tx
              .insert(newsItem)
              .values(
                entries.map((entry) => ({
                  organizationId,
                  sourceId: source.id,
                  title: entry.title,
                  url: entry.url,
                  excerpt: entry.excerpt,
                  publishedAt: entry.publishedAt,
                  deadline: suggestDeadline(`${entry.title}\n${entry.excerpt}`, options.today),
                })),
              )
              .onConflictDoNothing({ target: [newsItem.organizationId, newsItem.url] })
              .returning({ id: newsItem.id })
          : []
        await tx
          .update(newsSource)
          .set({
            lastFetchedAt: now,
            lastStatus: 'ok',
            etag: response.etag,
            lastModified: response.lastModified,
            knownLinks,
          })
          .where(eq(newsSource.id, source.id))
        return inserted.length
      })
    } catch (error) {
      const code =
        error instanceof FetchError || error instanceof DomainError
          ? error.code
          : 'news_fetch_failed'
      log('news.fetch.source_failed', { organizationId, sourceId: source.id, code })
      result.failed += 1
      await withTenant(db, scope, (tx) =>
        tx
          .update(newsSource)
          .set({ lastFetchedAt: now, lastStatus: code })
          .where(eq(newsSource.id, source.id)),
      )
    }
  }

  result.summarized = await summarizePending(options)
  return result
}

/**
 * Summaries of recent items that have none yet, each in the name of the
 * person who created its source – as long as that person may still curate
 * news. An attempt is recorded either way, so a failing item is not retried
 * on every run; the advisory team can summarize it by hand.
 */
async function summarizePending(options: NewsFetchOptions): Promise<number> {
  const { db, organizationId } = options
  const scope = { organizationId, userId: null }
  const since = new Date(Date.now() - SUMMARY_WINDOW_DAYS * 86_400_000)
  const pending = await withTenant(db, scope, (tx) =>
    tx
      .select({
        id: newsItem.id,
        title: newsItem.title,
        url: newsItem.url,
        excerpt: newsItem.excerpt,
        deadline: newsItem.deadline,
        createdBy: newsSource.createdBy,
      })
      .from(newsItem)
      .innerJoin(newsSource, eq(newsSource.id, newsItem.sourceId))
      .where(
        and(
          isNull(newsItem.summarizedAt),
          eq(newsItem.status, 'new'),
          gte(newsItem.createdAt, since),
          options.sourceIds ? inArray(newsItem.sourceId, options.sourceIds) : undefined,
        ),
      )
      .orderBy(desc(newsItem.createdAt), desc(newsItem.id))
      .limit(options.summaryLimit ?? SUMMARY_LIMIT),
  )

  const contexts = new Map<string, RequestContext | null>()
  let summarized = 0
  for (const item of pending) {
    if (!item.createdBy) continue
    let ctx = contexts.get(item.createdBy)
    if (ctx === undefined) {
      const built = await buildContextForUser(db, options.modules, item.createdBy, organizationId)
      ctx =
        built &&
        built.isModuleEnabled('news') &&
        built.isModuleEnabled('assistant') &&
        built.can('news.item.manage')
          ? built
          : null
      contexts.set(item.createdBy, ctx)
    }
    if (!ctx) continue

    const page = await readPage(options.fetcher, item.url)
    const text = [item.excerpt, page].filter(Boolean).join('\n\n')
    let summary: string | null = null
    if (text) {
      try {
        summary = await summarizeNews(
          db,
          ctx,
          options.env,
          { itemId: item.id, title: item.title, text },
          { provider: options.provider },
        )
      } catch (error) {
        const code = error instanceof DomainError ? error.code : 'unknown'
        options.log?.('news.summary.failed', { organizationId, itemId: item.id, code })
        // Rate limit: stop here, the next run continues.
        if (code === 'ai_rate_limited') break
      }
    }
    const deadline = item.deadline ?? suggestDeadline(`${item.title}\n${text}`, options.today)
    await withTenant(db, ctx.scope, (tx) =>
      tx
        .update(newsItem)
        .set({ summary: summary ?? sql`${newsItem.summary}`, summarizedAt: new Date(), deadline })
        .where(eq(newsItem.id, item.id)),
    )
    if (summary) summarized += 1
  }
  return summarized
}
