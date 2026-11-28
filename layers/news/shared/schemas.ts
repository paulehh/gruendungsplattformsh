import { z } from 'zod'
import { isDayKey } from '../../core/shared/time'

/** Zod schemas and DTO types of the news module, shared by client and server. */

export const NEWS_SOURCE_KINDS = ['rss', 'web'] as const
export type NewsSourceKind = (typeof NEWS_SOURCE_KINDS)[number]
export const NEWS_ITEM_STATUSES = ['new', 'curated', 'dismissed'] as const
export type NewsItemStatus = (typeof NEWS_ITEM_STATUSES)[number]

export const NEWS_PAGE_SIZE = 20
/** Longest summary the assistant may write or an advisor may enter. */
export const SUMMARY_MAX = 2000

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value)
const blankToNull = (value: unknown) => (value === '' ? null : value)

const day = z.string().refine(isDayKey, { message: 'invalid_date' })
const optionalDay = z.preprocess(blankToNull, day.nullable())
/** Only web addresses – never `javascript:` or `file:`. */
const webUrl = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (value) => {
      try {
        const url = new URL(value)
        return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username
      } catch {
        return false
      }
    },
    { message: 'invalid_url' },
  )

// --- sources ----------------------------------------------------------------

const sourceFields = {
  name: z.string().trim().min(1).max(120),
  url: webUrl,
  kind: z.enum(NEWS_SOURCE_KINDS),
  linkFilter: z.string().trim().max(200),
  active: z.boolean(),
}

export const sourceCreateSchema = z.object({
  ...sourceFields,
  linkFilter: sourceFields.linkFilter.default(''),
  active: sourceFields.active.default(true),
})
export type SourceCreateInput = z.input<typeof sourceCreateSchema>

export const sourceUpdateSchema = z.object(sourceFields).partial()
export type SourceUpdateInput = z.input<typeof sourceUpdateSchema>

// --- items ------------------------------------------------------------------

export const itemListQuerySchema = z.object({
  status: z.preprocess(blankToUndefined, z.enum(NEWS_ITEM_STATUSES).default('new')),
  q: z.preprocess(blankToUndefined, z.string().trim().max(200).optional()),
  sourceId: z.preprocess(blankToUndefined, z.uuid().optional()),
  page: z.coerce.number().int().min(1).default(1),
})
export type ItemListQuery = z.output<typeof itemListQuerySchema>

/** An item entered by hand – for calls that no source delivers. Curated right away. */
export const itemCreateSchema = z.object({
  title: z.string().trim().min(1).max(300),
  url: webUrl,
  summary: z.string().trim().max(SUMMARY_MAX).default(''),
  deadline: optionalDay.default(null),
})
export type ItemCreateInput = z.input<typeof itemCreateSchema>

export const itemUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    summary: z.string().trim().max(SUMMARY_MAX),
    deadline: optionalDay,
    status: z.enum(NEWS_ITEM_STATUSES),
  })
  .partial()
export type ItemUpdateInput = z.input<typeof itemUpdateSchema>

// --- shares -----------------------------------------------------------------

export const shareCreateSchema = z.object({
  teamIds: z.array(z.uuid()).min(1).max(100),
  note: z.string().trim().max(1000).default(''),
})
export type ShareCreateInput = z.input<typeof shareCreateSchema>

export const sharedListQuerySchema = z.object({
  teamId: z.preprocess(blankToUndefined, z.uuid().optional()),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

// --- DTOs -------------------------------------------------------------------

export interface NewsSourceDto {
  id: string
  name: string
  url: string
  kind: NewsSourceKind
  linkFilter: string
  active: boolean
  lastFetchedAt: string | null
  /** `ok` or an error code (`errors.<code>`). */
  lastStatus: string | null
  itemCount: number
  createdAt: string
}

export interface NewsShareDto {
  id: string
  teamId: string
  teamName: string
  note: string
  sharedAt: string
  sharedByName: string | null
}

export interface NewsItemDto {
  id: string
  sourceId: string | null
  sourceName: string | null
  title: string
  url: string
  excerpt: string
  summary: string
  summarizedAt: string | null
  publishedAt: string | null
  deadline: string | null
  status: NewsItemStatus
  curatedByName: string | null
  curatedAt: string | null
  createdAt: string
  shares: NewsShareDto[]
}

export interface NewsItemPageDto {
  items: NewsItemDto[]
  total: number
  page: number
  pageSize: number
  /** Number of items per status (same search and source filter). */
  counts: Record<NewsItemStatus, number>
}

/** What a founding team sees: a forwarded item with the advisory team's note. */
export interface SharedNewsDto {
  id: string
  itemId: string
  teamId: string
  teamName: string
  title: string
  url: string
  summary: string
  deadline: string | null
  note: string
  sharedAt: string
  sharedByName: string | null
}

export interface NewsFetchRequestDto {
  /** `false`: a fetch of this organization is already waiting. */
  queued: boolean
}
