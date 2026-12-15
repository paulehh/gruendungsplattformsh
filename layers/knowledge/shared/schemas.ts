import { z } from 'zod'
import { DIMENSION_KEY_PATTERN, MAX_LEVEL, MIN_LEVEL } from './dimensions'

/** Zod schemas and DTO types shared by client forms and server handlers. */

/** `faq`: question (title) and answer (body) of the cheat sheet, advisory team only (D9). */
export const ARTICLE_TYPES = ['article', 'template', 'checklist', 'link', 'faq'] as const
export const ARTICLE_STATUSES = ['draft', 'published'] as const
export const ARTICLE_AUDIENCES = ['all', 'advisors'] as const
export const ARTICLE_SOURCES = ['manual', 'import'] as const

export type ArticleType = (typeof ARTICLE_TYPES)[number]
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number]
export type ArticleAudience = (typeof ARTICLE_AUDIENCES)[number]
export type ArticleSource = (typeof ARTICLE_SOURCES)[number]

/**
 * Cheat sheet entries (D9) are for the advisory team only, whatever the form
 * or an import says. The database enforces the same rule.
 */
export function audienceForType(type: ArticleType, audience: ArticleAudience): ArticleAudience {
  return type === 'faq' ? 'advisors' : audience
}

export const MAX_TITLE_LENGTH = 200
export const MAX_SUMMARY_LENGTH = 500
export const MAX_BODY_LENGTH = 100_000
export const MAX_TAG_LENGTH = 40
export const MAX_TAGS = 20
export const MAX_LINKS = 30

/** Only http(s) links – a `javascript:` URL must never end up in an href. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

const httpUrl = z.string().trim().max(2000).refine(isHttpUrl, { error: 'invalid_url' })

export const articleLinkSchema = z
  .object({
    dimensionKey: z.string().regex(DIMENSION_KEY_PATTERN),
    levelMin: z.number().int().min(MIN_LEVEL).max(MAX_LEVEL),
    levelMax: z.number().int().min(MIN_LEVEL).max(MAX_LEVEL),
  })
  .refine((link) => link.levelMin <= link.levelMax, {
    path: ['levelMax'],
    error: 'invalid_level_range',
  })

const fields = {
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
  categoryId: z.uuid().nullable(),
  type: z.enum(ARTICLE_TYPES),
  summary: z.string().trim().max(MAX_SUMMARY_LENGTH),
  body: z.string().max(MAX_BODY_LENGTH),
  url: httpUrl.nullable(),
  tags: z.array(z.string().trim().min(1).max(MAX_TAG_LENGTH)).max(MAX_TAGS),
  status: z.enum(ARTICLE_STATUSES),
  audience: z.enum(ARTICLE_AUDIENCES),
  links: z.array(articleLinkSchema).max(MAX_LINKS),
}

export const articleCreateSchema = z.object({
  title: fields.title,
  categoryId: fields.categoryId.default(null),
  type: fields.type.default('article'),
  summary: fields.summary.default(''),
  body: fields.body.default(''),
  url: fields.url.default(null),
  tags: fields.tags.default([]),
  status: fields.status.default('draft'),
  audience: fields.audience.default('all'),
  links: fields.links.default([]),
})
export type ArticleCreateInput = z.input<typeof articleCreateSchema>
export type ArticleCreateData = z.output<typeof articleCreateSchema>

/** PATCH: every field optional, no defaults (absent = unchanged). */
export const articleUpdateSchema = z.object(fields).partial()
export type ArticleUpdateData = z.output<typeof articleUpdateSchema>

/** Query strings send empty values as '' – treat them as "not set". */
const optionalParam = <S extends z.ZodType>(schema: S) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional())

export const DEFAULT_PAGE_SIZE = 10

export const articleListQuerySchema = z.object({
  q: optionalParam(z.string().trim().max(200)),
  categoryId: optionalParam(z.uuid()),
  tag: optionalParam(z.string().trim().max(MAX_TAG_LENGTH)),
  type: optionalParam(z.enum(ARTICLE_TYPES)),
  status: optionalParam(z.enum(ARTICLE_STATUSES)),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(DEFAULT_PAGE_SIZE),
})
export type ArticleListQuery = z.output<typeof articleListQuerySchema>

/** Cheat sheet (D9): search in questions and answers. */
export const faqListQuerySchema = z.object({
  q: optionalParam(z.string().trim().max(200)),
})

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).default(''),
})
export const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500),
    /** Moves the category one place up or down in the list. */
    move: z.enum(['up', 'down']),
  })
  .partial()

export const IMPORT_FORMATS = ['json', 'csv'] as const
export type ImportFormat = (typeof IMPORT_FORMATS)[number]
export const MAX_IMPORT_CONTENT_LENGTH = 2_000_000

export const importRequestSchema = z.object({
  format: z.enum(IMPORT_FORMATS),
  content: z.string().min(1).max(MAX_IMPORT_CONTENT_LENGTH),
  dryRun: z.boolean().default(true),
  /** Status for rows that do not bring their own. */
  defaultStatus: z.enum(ARTICLE_STATUSES).default('draft'),
})

// --- DTOs --------------------------------------------------------------------

export interface ArticleLinkDto {
  dimensionKey: string
  levelMin: number
  levelMax: number
}

/** Marks a search hit inside `ArticleListItemDto.excerpt` (private-use chars). */
export const HIGHLIGHT_START = String.fromCharCode(0xe000)
export const HIGHLIGHT_END = String.fromCharCode(0xe001)

export interface ArticleListItemDto {
  id: string
  slug: string
  title: string
  summary: string
  /**
   * Plain text. When a search term was given the matches are wrapped in
   * HIGHLIGHT_START / HIGHLIGHT_END – render with <KnowledgeHighlight>,
   * never as HTML.
   */
  excerpt: string
  type: ArticleType
  status: ArticleStatus
  audience: ArticleAudience
  tags: string[]
  categoryId: string | null
  categoryName: string | null
  links: ArticleLinkDto[]
  updatedAt: string
  /** Only in search results: found by matching words, by similar meaning or both. */
  match?: 'text' | 'meaning' | 'both'
}

export interface ArticleDetailDto extends ArticleListItemDto {
  body: string
  url: string | null
  source: ArticleSource
  externalId: string | null
  createdAt: string
}

export interface ArticleListDto {
  items: ArticleListItemDto[]
  total: number
  page: number
  pageSize: number
  /**
   * Set when the search also looked for similar meaning (semantic search).
   * `external`: the search terms went to an external service for that.
   */
  semantic?: { external: boolean } | null
}

/** One entry of the cheat sheet (D9): question = title, answer = Markdown body. */
export interface FaqEntryDto {
  id: string
  slug: string
  question: string
  answer: string
  status: ArticleStatus
  categoryId: string | null
  updatedAt: string
}

export interface FaqListDto {
  /** By category in the order of the knowledge base; entries without category last. */
  groups: Array<{ categoryId: string | null; categoryName: string | null; entries: FaqEntryDto[] }>
  total: number
}

export interface CategoryDto {
  id: string
  name: string
  slug: string
  description: string
  position: number
  /** Articles in this category that the caller may see. */
  articleCount: number
}

export interface CategoryListDto {
  categories: CategoryDto[]
  /** Visible articles without a category. */
  uncategorizedCount: number
}

export type ImportAction = 'create' | 'update' | 'skip'

export interface ImportPreviewRow {
  /** 1-based number of the data row in the file. */
  row: number
  title: string
  category: string | null
  categoryIsNew: boolean
  externalId: string | null
  action: ImportAction
  /** Error codes (`knowledge.import.errors.<code>`); a row with errors is skipped. */
  errors: string[]
}

export interface ImportResultDto {
  dryRun: boolean
  /** File-level problem (`knowledge.import.fileErrors.<code>`), nothing was read. */
  fileError: string | null
  created: number
  updated: number
  skipped: number
  rows: ImportPreviewRow[]
}
