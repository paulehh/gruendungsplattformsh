import { and, asc, count, eq, inArray, ne } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { recordAudit } from '../../../core/server/services/audit'
import { conflict, notFound } from '../../../core/shared/errors'
import type { NewsSourceDto, sourceCreateSchema, sourceUpdateSchema } from '../../shared/schemas'
import { newsItem, newsSource } from '../db/schema'

type SourceRow = typeof newsSource.$inferSelect

function toDto(row: SourceRow, itemCount: number): NewsSourceDto {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    kind: row.kind,
    linkFilter: row.linkFilter,
    active: row.active,
    lastFetchedAt: row.lastFetchedAt?.toISOString() ?? null,
    lastStatus: row.lastStatus,
    itemCount,
    createdAt: row.createdAt.toISOString(),
  }
}

/** Loads a source under row level security (another organization's: 404). */
export async function loadSource(db: Tx, sourceId: string): Promise<SourceRow> {
  const [row] = await db.select().from(newsSource).where(eq(newsSource.id, sourceId))
  if (!row) throw notFound('news_source_not_found')
  return row
}

export async function listSources(db: Tx, ctx: RequestContext): Promise<NewsSourceDto[]> {
  ctx.authorize('news.item.read')
  const rows = await db.select().from(newsSource).orderBy(asc(newsSource.name), asc(newsSource.id))
  const counts = rows.length
    ? await db
        .select({ sourceId: newsItem.sourceId, n: count() })
        .from(newsItem)
        .where(
          inArray(
            newsItem.sourceId,
            rows.map((row) => row.id),
          ),
        )
        .groupBy(newsItem.sourceId)
    : []
  return rows.map((row) => toDto(row, counts.find((entry) => entry.sourceId === row.id)?.n ?? 0))
}

async function assertUniqueUrl(db: Tx, url: string, exceptId?: string): Promise<void> {
  const [existing] = await db
    .select({ id: newsSource.id })
    .from(newsSource)
    .where(
      exceptId
        ? and(eq(newsSource.url, url), ne(newsSource.id, exceptId))
        : eq(newsSource.url, url),
    )
  if (existing) throw conflict('news_source_exists')
}

/**
 * Sources make the server contact foreign addresses (ADR 0019) – creating,
 * changing and deleting them is recorded in the audit trail (ids only).
 */
export async function createSource(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof sourceCreateSchema>,
): Promise<NewsSourceDto> {
  ctx.authorize('news.source.manage')
  await assertUniqueUrl(db, input.url)
  const [row] = await db
    .insert(newsSource)
    .values({ ...input, organizationId: ctx.organization.id, createdBy: ctx.user.id })
    .returning()
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'news.source.created',
    entityType: 'news_source',
    entityId: row!.id,
    meta: { kind: row!.kind },
  })
  return toDto(row!, 0)
}

export async function updateSource(
  db: Tx,
  ctx: RequestContext,
  sourceId: string,
  input: z.output<typeof sourceUpdateSchema>,
): Promise<NewsSourceDto> {
  ctx.authorize('news.source.manage')
  const current = await loadSource(db, sourceId)
  if (input.url && input.url !== current.url) await assertUniqueUrl(db, input.url, sourceId)
  // A different address or kind starts over: no cached headers, no known links.
  const restart =
    (input.url !== undefined && input.url !== current.url) ||
    (input.kind !== undefined && input.kind !== current.kind) ||
    (input.linkFilter !== undefined && input.linkFilter !== current.linkFilter)
  const [row] = await db
    .update(newsSource)
    .set({
      ...input,
      ...(restart ? { etag: null, lastModified: null, knownLinks: [], lastStatus: null } : {}),
    })
    .where(eq(newsSource.id, sourceId))
    .returning()
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'news.source.updated',
    entityType: 'news_source',
    entityId: sourceId,
    meta: { fields: Object.keys(input).sort() },
  })
  const [{ n } = { n: 0 }] = await db
    .select({ n: count() })
    .from(newsItem)
    .where(eq(newsItem.sourceId, sourceId))
  return toDto(row!, n)
}

/**
 * Removes a source with its new and dismissed items. Curated items stay –
 * they may have been forwarded to teams – and keep no source.
 */
export async function deleteSource(db: Tx, ctx: RequestContext, sourceId: string): Promise<void> {
  ctx.authorize('news.source.manage')
  await loadSource(db, sourceId)
  await db
    .delete(newsItem)
    .where(and(eq(newsItem.sourceId, sourceId), ne(newsItem.status, 'curated')))
  await db.delete(newsSource).where(eq(newsSource.id, sourceId))
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'news.source.deleted',
    entityType: 'news_source',
    entityId: sourceId,
  })
}
