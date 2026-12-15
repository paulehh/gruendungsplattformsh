import type { Database } from '../../../core/server/db/client'
import type { SeedOrg, SeedRefs } from '../../../core/server/db/seed'
import { audienceForType } from '../../shared/schemas'
import { nextFreeSlug, slugify } from '../../shared/slug'
import { insertArticleRecord } from '../services/articles'
import { insertCategoryRecord } from '../services/categories'
import type { SeedArticle, SeedCategory } from './seed-content'
import {
  NORDSTADT_ARTICLES,
  NORDSTADT_CATEGORIES,
  NORDSTADT_FAQ,
  SUEDHAFEN_ARTICLES,
  SUEDHAFEN_CATEGORIES,
} from './seed-content'

async function seedOrganization(
  db: Database,
  org: SeedOrg,
  categories: SeedCategory[],
  articles: SeedArticle[],
): Promise<void> {
  const created: Array<{ id: string; name: string; slug: string; position: number }> = []
  for (const category of categories) {
    created.push(await insertCategoryRecord(db, org.id, category, created))
  }
  const categoryId = new Map(created.map((category) => [category.name, category.id]))

  const slugs = new Set<string>()
  for (const article of articles) {
    const slug = nextFreeSlug(slugify(article.title), slugs)
    slugs.add(slug)
    await insertArticleRecord(db, {
      organizationId: org.id,
      title: article.title,
      slug,
      categoryId: article.category ? (categoryId.get(article.category) ?? null) : null,
      type: article.type ?? 'article',
      summary: article.summary,
      body: article.body,
      url: article.url ?? null,
      tags: article.tags,
      status: article.status ?? 'published',
      audience: audienceForType(article.type ?? 'article', article.audience ?? 'all'),
      source: 'manual',
      userId: org.users.advisor,
      links: article.links,
    })
  }
}

/** Demo content: categories, articles, readiness links and retrieval chunks. */
export async function seed(db: Database, refs: SeedRefs): Promise<void> {
  await seedOrganization(db, refs.nordstadt, NORDSTADT_CATEGORIES, [
    ...NORDSTADT_ARTICLES,
    ...NORDSTADT_FAQ,
  ])
  await seedOrganization(db, refs.suedhafen, SUEDHAFEN_CATEGORIES, SUEDHAFEN_ARTICLES)
}
