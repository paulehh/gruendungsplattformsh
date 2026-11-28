import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Queryable, Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, notFound } from '../../../core/shared/errors'
import type {
  categoryCreateSchema,
  CategoryDto,
  CategoryListDto,
  categoryUpdateSchema,
} from '../../shared/schemas'
import { nextFreeSlug, slugify } from '../../shared/slug'
import { knowledgeArticle, knowledgeCategory } from '../db/schema'
import { articleVisibility } from './articles'

/** Categories with the number of articles the caller may see. */
export async function listCategories(db: Tx, ctx: RequestContext): Promise<CategoryListDto> {
  ctx.authorize('knowledge.article.read')
  const visible = articleVisibility(ctx)

  const categories = await db
    .select({
      id: knowledgeCategory.id,
      name: knowledgeCategory.name,
      slug: knowledgeCategory.slug,
      description: knowledgeCategory.description,
      position: knowledgeCategory.position,
      articleCount: sql<number>`count(${knowledgeArticle.id})::int`,
    })
    .from(knowledgeCategory)
    // The visibility rule is part of the join, so hidden articles are not counted.
    .leftJoin(knowledgeArticle, and(eq(knowledgeArticle.categoryId, knowledgeCategory.id), visible))
    .groupBy(knowledgeCategory.id)
    .orderBy(asc(knowledgeCategory.position), asc(knowledgeCategory.name))

  const [uncategorized] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(knowledgeArticle)
    .where(and(isNull(knowledgeArticle.categoryId), visible))

  return { categories, uncategorizedCount: uncategorized?.count ?? 0 }
}

async function allCategories(db: Queryable) {
  return db
    .select({
      id: knowledgeCategory.id,
      name: knowledgeCategory.name,
      slug: knowledgeCategory.slug,
      description: knowledgeCategory.description,
      position: knowledgeCategory.position,
    })
    .from(knowledgeCategory)
    .orderBy(asc(knowledgeCategory.position), asc(knowledgeCategory.name))
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Inserts a category at the end of the list. No permission check – callers
 * are `createCategory`, the import and the seed.
 */
export async function insertCategoryRecord(
  db: Queryable,
  organizationId: string,
  input: { name: string; description?: string },
  existing: ReadonlyArray<{ slug: string; position: number }>,
): Promise<{ id: string; name: string; slug: string; position: number }> {
  const slug = nextFreeSlug(
    slugify(input.name, 'kategorie'),
    new Set(existing.map((category) => category.slug)),
  )
  const position = existing.reduce((max, category) => Math.max(max, category.position), -1) + 1
  const [created] = await db
    .insert(knowledgeCategory)
    .values({
      organizationId,
      name: input.name,
      description: input.description ?? '',
      slug,
      position,
    })
    .returning({
      id: knowledgeCategory.id,
      name: knowledgeCategory.name,
      slug: knowledgeCategory.slug,
      position: knowledgeCategory.position,
    })
  return created!
}

export async function createCategory(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof categoryCreateSchema>,
): Promise<CategoryDto> {
  ctx.authorize('knowledge.category.manage')
  const existing = await allCategories(db)
  if (existing.some((category) => sameName(category.name, input.name))) {
    throw conflict('category_exists')
  }
  const created = await insertCategoryRecord(db, ctx.organization.id, input, existing)
  return { ...created, description: input.description, articleCount: 0 }
}

export async function updateCategory(
  db: Tx,
  ctx: RequestContext,
  categoryId: string,
  input: z.output<typeof categoryUpdateSchema>,
): Promise<void> {
  ctx.authorize('knowledge.category.manage')
  const categories = await allCategories(db)
  const index = categories.findIndex((category) => category.id === categoryId)
  if (index === -1) throw notFound('category_not_found')

  if (input.name !== undefined || input.description !== undefined) {
    if (
      input.name !== undefined &&
      categories.some(
        (category) => category.id !== categoryId && sameName(category.name, input.name!),
      )
    ) {
      throw conflict('category_exists')
    }
    await db
      .update(knowledgeCategory)
      .set({ name: input.name, description: input.description })
      .where(eq(knowledgeCategory.id, categoryId))
  }

  if (input.move) {
    const target = input.move === 'up' ? index - 1 : index + 1
    if (target < 0 || target >= categories.length) return
    const order = categories.map((category) => category.id)
    ;[order[index], order[target]] = [order[target]!, order[index]!]
    // Renumber everything: keeps positions dense whatever the state before.
    for (const [position, id] of order.entries()) {
      if (categories.find((category) => category.id === id)?.position !== position) {
        await db.update(knowledgeCategory).set({ position }).where(eq(knowledgeCategory.id, id))
      }
    }
  }
}

export async function deleteCategory(
  db: Tx,
  ctx: RequestContext,
  categoryId: string,
): Promise<void> {
  ctx.authorize('knowledge.category.manage')
  const [used] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(knowledgeArticle)
    .where(eq(knowledgeArticle.categoryId, categoryId))
  if ((used?.count ?? 0) > 0) throw conflict('category_not_empty')
  const deleted = await db
    .delete(knowledgeCategory)
    .where(eq(knowledgeCategory.id, categoryId))
    .returning({ id: knowledgeCategory.id })
  if (deleted.length === 0) throw notFound('category_not_found')
}
