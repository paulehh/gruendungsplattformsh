import type { SQL } from 'drizzle-orm'
import { sql } from 'drizzle-orm'
import {
  check,
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { createdAt, id, tenantIsolation, updatedAt } from '../../../core/server/db/helpers'
import { organization, user } from '../../../core/server/db/schema'

// Explicit relative imports only: this file is also loaded by drizzle-kit and
// by the seed script, where Nuxt aliases do not exist.

/** PostgreSQL full-text search document. Only ever written by the database. */
const tsvector = customType<{ data: string }>({
  dataType: () => 'tsvector',
})

/**
 * pgvector column without a fixed dimension, so that the embedding model can
 * be swapped per organization. `embedding_model` says which model produced a
 * vector; similarity queries must filter on it. See README → "Offene Punkte".
 */
const vector = customType<{ data: number[]; driverData: string }>({
  dataType: () => 'vector',
  toDriver: (value) => `[${value.join(',')}]`,
  fromDriver: (value) =>
    value
      .slice(1, -1)
      .split(',')
      .filter((part) => part !== '')
      .map(Number),
})

export const knowledgeArticleTypeEnum = pgEnum('knowledge_article_type', [
  'article',
  'template',
  'checklist',
  'link',
  'faq',
])
export const knowledgeArticleStatusEnum = pgEnum('knowledge_article_status', ['draft', 'published'])
/** `all`: founders and advisory team. `advisors`: advisory team only. */
export const knowledgeAudienceEnum = pgEnum('knowledge_audience', ['all', 'advisors'])
export const knowledgeSourceEnum = pgEnum('knowledge_source', ['manual', 'import'])

export const knowledgeCategory = pgTable(
  'knowledge_category',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description').notNull().default(''),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('knowledge_category_org_slug_unique').on(t.organizationId, t.slug),
    index('knowledge_category_org_position_idx').on(t.organizationId, t.position),
    tenantIsolation('knowledge_category', t.organizationId),
  ],
)

export const knowledgeArticle = pgTable(
  'knowledge_article',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id').references(() => knowledgeCategory.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    summary: text('summary').notNull().default(''),
    /** Markdown. Rendered with html disabled (UiMarkdown). */
    body: text('body').notNull().default(''),
    type: knowledgeArticleTypeEnum('type').notNull().default('article'),
    /** External resource; http(s) only (validated in shared/schemas.ts). */
    url: text('url'),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: knowledgeArticleStatusEnum('status').notNull().default('draft'),
    audience: knowledgeAudienceEnum('audience').notNull().default('all'),
    source: knowledgeSourceEnum('source').notNull().default('manual'),
    /** Id in the system the article was imported from (upsert key). */
    externalId: text('external_id'),
    /** German full-text document: title (A), summary (B), body (C). */
    search: tsvector('search').generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('german', coalesce(${knowledgeArticle.title}, '')), 'A') || setweight(to_tsvector('german', coalesce(${knowledgeArticle.summary}, '')), 'B') || setweight(to_tsvector('german', coalesce(${knowledgeArticle.body}, '')), 'C')`,
    ),
    createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('knowledge_article_org_slug_unique').on(t.organizationId, t.slug),
    // NULLs are distinct, so articles without an external id never collide.
    uniqueIndex('knowledge_article_org_external_unique').on(t.organizationId, t.externalId),
    index('knowledge_article_org_category_idx').on(t.organizationId, t.categoryId),
    index('knowledge_article_search_idx').using('gin', t.search),
    // Cheat sheet entries (D9) are for the advisory team only. Compared as
    // text: a new enum value cannot be used in the migration that adds it.
    check(
      'knowledge_article_faq_advisors',
      sql`${t.type}::text <> 'faq' or ${t.audience} = 'advisors'`,
    ),
    tenantIsolation('knowledge_article', t.organizationId),
  ],
)

/**
 * Loose link from an article to a readiness dimension and level range
 * ("helps with levels 2–4 of dimension customer"). By key, without a foreign
 * key into the readiness module.
 */
export const knowledgeArticleLink = pgTable(
  'knowledge_article_link',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    articleId: uuid('article_id')
      .notNull()
      .references(() => knowledgeArticle.id, { onDelete: 'cascade' }),
    dimensionKey: text('dimension_key').notNull(),
    levelMin: integer('level_min').notNull(),
    levelMax: integer('level_max').notNull(),
  },
  (t) => [
    index('knowledge_article_link_article_idx').on(t.articleId),
    index('knowledge_article_link_dimension_idx').on(t.organizationId, t.dimensionKey),
    tenantIsolation('knowledge_article_link', t.organizationId),
  ],
)

/** Retrieval unit for the AI assistant (RAG). Rebuilt whenever an article is saved. */
export const knowledgeChunk = pgTable(
  'knowledge_chunk',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    articleId: uuid('article_id')
      .notNull()
      .references(() => knowledgeArticle.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    /** Article title and section heading – context for search and prompts. */
    heading: text('heading').notNull().default(''),
    content: text('content').notNull(),
    search: tsvector('search').generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('german', coalesce(${knowledgeChunk.heading}, '')), 'A') || setweight(to_tsvector('german', coalesce(${knowledgeChunk.content}, '')), 'B')`,
    ),
    /** Hybrid search (ADR 0016): set by the indexing job of the assistant. */
    embedding: vector('embedding'),
    embeddingModel: text('embedding_model'),
    createdAt: createdAt(),
  },
  (t) => [
    index('knowledge_chunk_article_idx').on(t.articleId, t.position),
    index('knowledge_chunk_search_idx').using('gin', t.search),
    index('knowledge_chunk_embedding_model_idx').on(t.organizationId, t.embeddingModel),
    tenantIsolation('knowledge_chunk', t.organizationId),
  ],
)
