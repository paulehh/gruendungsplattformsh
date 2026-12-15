import { DIMENSION_KEY_PATTERN, MAX_LEVEL, MIN_LEVEL } from './dimensions'
import type { ArticleAudience, ArticleStatus, ArticleType, ImportFormat } from './schemas'
import {
  isHttpUrl,
  MAX_BODY_LENGTH,
  MAX_SUMMARY_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TITLE_LENGTH,
} from './schemas'

/**
 * Tolerant parser for article imports (JSON or CSV). Pure: no database, no
 * framework. The format is documented in layers/knowledge/README.md.
 */

export const MAX_IMPORT_ROWS = 500

export type ImportFileError =
  | 'invalid_json'
  | 'not_a_list'
  | 'no_rows'
  | 'missing_title_column'
  | 'too_many_rows'
  | 'unterminated_quote'

export interface ImportRowData {
  title: string
  summary: string
  body: string
  category: string | null
  tags: string[]
  type: ArticleType
  url: string | null
  externalId: string | null
  status: ArticleStatus | null
  audience: ArticleAudience | null
  link: { dimensionKey: string; levelMin: number; levelMax: number } | null
}

export interface ParsedImportRow {
  /** 1-based number of the data row. */
  row: number
  title: string
  data: ImportRowData | null
  errors: string[]
}

export interface ParsedImport {
  fileError: ImportFileError | null
  rows: ParsedImportRow[]
}

type Field =
  | 'title'
  | 'summary'
  | 'body'
  | 'category'
  | 'tags'
  | 'type'
  | 'url'
  | 'externalId'
  | 'status'
  | 'audience'
  | 'dimensionKey'
  | 'levelMin'
  | 'levelMax'

/** Accepted column / property names (compared after normalization). */
const FIELD_ALIASES: Record<Field, string[]> = {
  title: ['title', 'titel', 'name', 'ueberschrift'],
  summary: [
    'summary',
    'zusammenfassung',
    'kurzbeschreibung',
    'teaser',
    'beschreibung',
    'description',
  ],
  body: ['body', 'inhalt', 'text', 'content'],
  category: ['category', 'kategorie', 'rubrik'],
  tags: ['tags', 'schlagworte', 'schlagwoerter', 'stichworte', 'keywords'],
  type: ['type', 'typ', 'art'],
  url: ['url', 'link'],
  externalId: ['externalid', 'externeid', 'id'],
  status: ['status'],
  audience: ['audience', 'zielgruppe', 'sichtbarkeit'],
  dimensionKey: ['dimensionkey', 'dimension'],
  levelMin: ['levelmin', 'stufevon', 'stufemin', 'levelvon'],
  levelMax: ['levelmax', 'stufebis', 'stufemax', 'levelbis'],
}

const TYPE_ALIASES: Record<string, ArticleType> = {
  article: 'article',
  artikel: 'article',
  template: 'template',
  vorlage: 'template',
  checklist: 'checklist',
  checkliste: 'checklist',
  link: 'link',
  faq: 'faq',
  frage: 'faq',
  spickzettel: 'faq',
}

const STATUS_ALIASES: Record<string, ArticleStatus> = {
  draft: 'draft',
  entwurf: 'draft',
  published: 'published',
  veroeffentlicht: 'published',
}

const AUDIENCE_ALIASES: Record<string, ArticleAudience> = {
  all: 'all',
  alle: 'all',
  advisors: 'advisors',
  beratung: 'advisors',
  beratungsteam: 'advisors',
  intern: 'advisors',
}

const DIMENSION_ALIASES: Record<string, string> = {
  kunde: 'customer',
  kunden: 'customer',
  technologie: 'technology',
  technik: 'technology',
  geschaeftsmodell: 'business_model',
  businessmodel: 'business_model',
  schutzrechte: 'ip',
  team: 'team',
  finanzierung: 'funding',
}

/** `Stufe von`, `stufe_von`, `Überschrift` → `stufevon`, `ueberschrift`. */
function normalizeKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '')
}

const FIELD_BY_ALIAS = new Map<string, Field>(
  (Object.entries(FIELD_ALIASES) as Array<[Field, string[]]>).flatMap(([field, aliases]) =>
    aliases.map((alias) => [alias, field] as [string, Field]),
  ),
)

type RawRow = Partial<Record<Field, unknown>>

function toText(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

function toTags(value: unknown): string[] {
  const parts = Array.isArray(value) ? value.map(toText) : toText(value).split(/[,;|]/)
  const tags: string[] = []
  for (const part of parts) {
    const tag = part.trim()
    if (tag && !tags.includes(tag)) tags.push(tag)
  }
  return tags
}

function toLevel(value: unknown): number | null | 'invalid' {
  const text = toText(value)
  if (text === '') return null
  if (!/^\d+$/.test(text)) return 'invalid'
  const level = Number(text)
  return level >= MIN_LEVEL && level <= MAX_LEVEL ? level : 'invalid'
}

/** Validates and normalizes one raw row. Error codes map to i18n keys. */
export function normalizeRow(raw: RawRow, row: number): ParsedImportRow {
  const errors: string[] = []
  const title = toText(raw.title)
  if (!title) errors.push('title_required')
  else if (title.length > MAX_TITLE_LENGTH) errors.push('title_too_long')

  const summary = toText(raw.summary)
  if (summary.length > MAX_SUMMARY_LENGTH) errors.push('summary_too_long')
  const body =
    typeof raw.body === 'string' ? raw.body.replace(/\r\n?/g, '\n').trim() : toText(raw.body)
  if (body.length > MAX_BODY_LENGTH) errors.push('body_too_long')

  const typeText = normalizeKey(toText(raw.type))
  const type = typeText === '' ? 'article' : TYPE_ALIASES[typeText]
  if (!type) errors.push('invalid_type')

  const urlText = toText(raw.url)
  if (urlText && !isHttpUrl(urlText)) errors.push('invalid_url')
  if (type === 'link' && !urlText) errors.push('url_required')

  const statusText = normalizeKey(toText(raw.status))
  const status = statusText === '' ? null : STATUS_ALIASES[statusText]
  if (status === undefined) errors.push('invalid_status')

  const audienceText = normalizeKey(toText(raw.audience))
  const audience = audienceText === '' ? null : AUDIENCE_ALIASES[audienceText]
  if (audience === undefined) errors.push('invalid_audience')

  const tags = toTags(raw.tags)
  if (tags.length > MAX_TAGS || tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
    errors.push('invalid_tags')
  }

  const dimensionText = toText(raw.dimensionKey)
  const dimensionKey = dimensionText
    ? (DIMENSION_ALIASES[normalizeKey(dimensionText)] ?? dimensionText.toLowerCase())
    : ''
  const levelMin = toLevel(raw.levelMin)
  const levelMax = toLevel(raw.levelMax)
  let link: ImportRowData['link'] = null
  if (levelMin === 'invalid' || levelMax === 'invalid') {
    errors.push('invalid_level')
  } else if (dimensionKey) {
    if (!DIMENSION_KEY_PATTERN.test(dimensionKey)) {
      errors.push('invalid_dimension')
    } else {
      // One level given → exactly that level; none given → the whole range.
      const min = levelMin ?? levelMax ?? MIN_LEVEL
      const max = levelMax ?? levelMin ?? MAX_LEVEL
      if (min > max) errors.push('invalid_level')
      else link = { dimensionKey, levelMin: min, levelMax: max }
    }
  } else if (levelMin !== null || levelMax !== null) {
    errors.push('level_without_dimension')
  }

  if (errors.length > 0) return { row, title, data: null, errors }
  return {
    row,
    title,
    errors,
    data: {
      title,
      summary,
      body,
      category: toText(raw.category) || null,
      tags,
      type: type!,
      url: urlText || null,
      externalId: toText(raw.externalId) || null,
      status: status ?? null,
      audience: audience ?? null,
      link,
    },
  }
}

// --- CSV -----------------------------------------------------------------------

export class CsvSyntaxError extends Error {}

/** Removes a leading byte order mark (Excel exports start with one). */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Picks the delimiter that occurs most often in the header line. */
export function detectDelimiter(content: string): ',' | ';' | '\t' {
  const header = content.split('\n', 1)[0] ?? ''
  const counts = { ';': 0, ',': 0, '\t': 0 }
  let quoted = false
  for (const char of header) {
    if (char === '"') quoted = !quoted
    else if (!quoted && char in counts) counts[char as keyof typeof counts] += 1
  }
  if (counts[';'] >= counts[','] && counts[';'] >= counts['\t'] && counts[';'] > 0) return ';'
  if (counts['\t'] > counts[',']) return '\t'
  return ','
}

/** RFC 4180 style parser: quoted fields, doubled quotes, line breaks in quotes. */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const content = stripBom(input).replace(/\r\n?/g, '\n')
  const separator = delimiter ?? detectDelimiter(content)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let fieldWasQuoted = false

  const endField = () => {
    row.push(fieldWasQuoted ? field : field.trim())
    field = ''
    fieldWasQuoted = false
  }
  const endRow = () => {
    endField()
    if (row.some((value) => value !== '')) rows.push(row)
    row = []
  }

  for (let i = 0; i < content.length; i++) {
    const char = content[i]!
    if (quoted) {
      if (char === '"') {
        if (content[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += char
      }
    } else if (char === '"' && field.trim() === '') {
      quoted = true
      fieldWasQuoted = true
      field = ''
    } else if (char === separator) {
      endField()
    } else if (char === '\n') {
      endRow()
    } else {
      field += char
    }
  }
  if (quoted) throw new CsvSyntaxError('Unterminated quoted field')
  if (field !== '' || row.length > 0) endRow()
  return rows
}

function mapHeader(header: string[]): Array<Field | null> {
  return header.map((name) => FIELD_BY_ALIAS.get(normalizeKey(name)) ?? null)
}

function parseCsvImport(content: string): ParsedImport {
  let table: string[][]
  try {
    table = parseCsv(content)
  } catch {
    return { fileError: 'unterminated_quote', rows: [] }
  }
  const [header, ...lines] = table
  if (!header || lines.length === 0) return { fileError: 'no_rows', rows: [] }
  const columns = mapHeader(header)
  if (!columns.includes('title')) return { fileError: 'missing_title_column', rows: [] }
  if (lines.length > MAX_IMPORT_ROWS) return { fileError: 'too_many_rows', rows: [] }

  return {
    fileError: null,
    rows: lines.map((line, index) => {
      const raw: RawRow = {}
      columns.forEach((field, column) => {
        if (field && raw[field] === undefined) raw[field] = line[column] ?? ''
      })
      return normalizeRow(raw, index + 1)
    }),
  }
}

// --- JSON ----------------------------------------------------------------------

function parseJsonImport(content: string): ParsedImport {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripBom(content))
  } catch {
    return { fileError: 'invalid_json', rows: [] }
  }
  // Either a plain list or an export wrapper like { "articles": [...] }.
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? Object.values(parsed).find(Array.isArray)
      : undefined
  if (!Array.isArray(list)) return { fileError: 'not_a_list', rows: [] }
  if (list.length === 0) return { fileError: 'no_rows', rows: [] }
  if (list.length > MAX_IMPORT_ROWS) return { fileError: 'too_many_rows', rows: [] }

  return {
    fileError: null,
    rows: list.map((item, index) => {
      const raw: RawRow = {}
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        for (const [key, value] of Object.entries(item)) {
          const field = FIELD_BY_ALIAS.get(normalizeKey(key))
          if (field && raw[field] === undefined) raw[field] = value
        }
      }
      return normalizeRow(raw, index + 1)
    }),
  }
}

export function parseImport(format: ImportFormat, content: string): ParsedImport {
  return format === 'csv' ? parseCsvImport(content) : parseJsonImport(content)
}
