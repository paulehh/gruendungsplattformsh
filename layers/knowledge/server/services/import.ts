import { and, eq, inArray } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { parseImport } from '../../shared/import'
import type { ImportPreviewRow, importRequestSchema, ImportResultDto } from '../../shared/schemas'
import { audienceForType } from '../../shared/schemas'
import { nextFreeSlug, slugify } from '../../shared/slug'
import { knowledgeArticle, knowledgeArticleLink, knowledgeCategory } from '../db/schema'
import { insertArticleRecord, rebuildChunks } from './articles'
import { insertCategoryRecord } from './categories'

/**
 * Imports articles from JSON/CSV (placeholder for the export of the existing
 * "Gründerplattform"). Rows with an `externalId` that already exists update
 * that article; all other valid rows create new ones. With `dryRun` nothing
 * is written and the result is a preview.
 *
 * Runs inside the caller's transaction: a failing import leaves no half state.
 */
export async function runImport(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof importRequestSchema>,
): Promise<ImportResultDto> {
  ctx.authorize('knowledge.import.run')
  const result: ImportResultDto = {
    dryRun: input.dryRun,
    fileError: null,
    created: 0,
    updated: 0,
    skipped: 0,
    rows: [],
  }

  const parsed = parseImport(input.format, input.content)
  if (parsed.fileError) return { ...result, fileError: parsed.fileError }

  // Everything the rows refer to is loaded once up front (no query per row).
  const categories = await db
    .select({
      id: knowledgeCategory.id,
      name: knowledgeCategory.name,
      slug: knowledgeCategory.slug,
      position: knowledgeCategory.position,
    })
    .from(knowledgeCategory)
  const categoryByName = new Map(categories.map((c) => [c.name.trim().toLowerCase(), c]))

  const externalIds = parsed.rows.flatMap((row) =>
    row.data?.externalId ? [row.data.externalId] : [],
  )
  const existing = externalIds.length
    ? await db
        .select({ id: knowledgeArticle.id, externalId: knowledgeArticle.externalId })
        .from(knowledgeArticle)
        .where(inArray(knowledgeArticle.externalId, externalIds))
    : []
  const articleByExternalId = new Map(existing.map((article) => [article.externalId!, article.id]))

  const slugs = new Set(
    (await db.select({ slug: knowledgeArticle.slug }).from(knowledgeArticle)).map(
      (row) => row.slug,
    ),
  )
  const seenExternalIds = new Set<string>()
  const newCategoryNames = new Set<string>()

  for (const row of parsed.rows) {
    const preview: ImportPreviewRow = {
      row: row.row,
      title: row.title,
      category: row.data?.category ?? null,
      categoryIsNew: false,
      externalId: row.data?.externalId ?? null,
      action: 'skip',
      errors: [...row.errors],
    }
    result.rows.push(preview)

    const data = row.data
    if (data?.externalId) {
      if (seenExternalIds.has(data.externalId)) preview.errors.push('duplicate_external_id')
      seenExternalIds.add(data.externalId)
    }
    if (!data || preview.errors.length > 0) {
      result.skipped += 1
      continue
    }

    // Category: reuse by name (case-insensitive) or create it on the fly.
    let categoryId: string | null = null
    if (data.category) {
      const key = data.category.toLowerCase()
      let category = categoryByName.get(key)
      preview.categoryIsNew = !category || newCategoryNames.has(key)
      if (!category && !input.dryRun) {
        category = await insertCategoryRecord(db, ctx.organization.id, { name: data.category }, [
          ...categoryByName.values(),
        ])
        categoryByName.set(key, category)
        newCategoryNames.add(key)
      }
      categoryId = category?.id ?? null
    }

    const existingId = data.externalId ? articleByExternalId.get(data.externalId) : undefined
    preview.action = existingId ? 'update' : 'create'
    if (existingId) result.updated += 1
    else result.created += 1
    if (input.dryRun) continue

    if (existingId) {
      await db
        .update(knowledgeArticle)
        .set({
          title: data.title,
          summary: data.summary,
          body: data.body,
          categoryId,
          tags: data.tags,
          type: data.type,
          url: data.url,
          // Status and audience of an existing article only change when the
          // file says so explicitly – a re-import must not unpublish anything.
          status: data.status ?? undefined,
          audience: data.type === 'faq' ? 'advisors' : (data.audience ?? undefined),
          updatedBy: ctx.user.id,
        })
        .where(eq(knowledgeArticle.id, existingId))
      if (data.link) {
        // Replace the link for this dimension, keep links to other dimensions.
        await db
          .delete(knowledgeArticleLink)
          .where(
            and(
              eq(knowledgeArticleLink.articleId, existingId),
              eq(knowledgeArticleLink.dimensionKey, data.link.dimensionKey),
            ),
          )
        await db
          .insert(knowledgeArticleLink)
          .values({ organizationId: ctx.organization.id, articleId: existingId, ...data.link })
      }
      await rebuildChunks(db, { ...data, organizationId: ctx.organization.id, id: existingId })
    } else {
      const slug = nextFreeSlug(slugify(data.title), slugs)
      slugs.add(slug)
      await insertArticleRecord(db, {
        organizationId: ctx.organization.id,
        title: data.title,
        slug,
        categoryId,
        type: data.type,
        summary: data.summary,
        body: data.body,
        url: data.url,
        tags: data.tags,
        status: data.status ?? input.defaultStatus,
        audience: audienceForType(data.type, data.audience ?? 'all'),
        source: 'import',
        externalId: data.externalId,
        userId: ctx.user.id,
        links: data.link ? [data.link] : [],
      })
    }
  }

  return result
}
