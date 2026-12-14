import { createCsv, csvAmount, csvNumber, csvText } from '../../../core/server/services/csv'
import type { DownloadFile } from '../../../core/server/services/download'
import { ZIP_MIME } from '../../../core/server/services/download'
import type { Cell, Sheet } from '../../../core/server/services/xlsx'
import { createXlsx, serialDate, sheetName } from '../../../core/server/services/xlsx'
import type { ZipEntry } from '../../../core/server/services/zip'
import { createZip } from '../../../core/server/services/zip'
import type { Locale } from '../../../core/shared/locale'
import { DEFAULT_LOCALE, LOCALE_TAGS, localized } from '../../../core/shared/locale'
import { fileSlug, fill } from '../../../core/shared/text'
import { toZonedInput, zonedDayKey } from '../../../core/shared/time'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { ExportColumn, ExportPart, ExportTable, ExportValue } from './sources'

/**
 * Builds the download of a subject access or a team package: one ZIP with a
 * plain text explanation, a workbook (overview plus one sheet per table), the
 * same data as JSON (machine readable, Art. 20 GDPR) and one CSV per table.
 * Texts and file names in the language of the caller (M7); CSV files keep
 * the German format (semicolon, decimal comma) in every language, as the
 * readme says. Nothing is rendered as HTML.
 */
const messages = localized({ de, en })
const packageTexts = (locale: Locale) => messages(locale).transfer.package

export const PACKAGE_FORMAT = 'gruendungsplattform.export'
export const PACKAGE_VERSION = 1

export interface PackageInput {
  kind: 'subject' | 'team'
  /** Person (subject access) or team (team package) the package is about. */
  about: { id: string; name: string; email?: string }
  organization: { id: string; name: string }
  /** Who created the package. */
  createdBy: { id: string; name: string }
  createdAt: Date
  /** Language of the person who creates the package (`ctx.locale`). */
  locale: Locale
  part: ExportPart
  /** Optional extra text files, e.g. the organization's privacy policy. */
  documents?: Array<{ path: string; text: string }>
}

/** `YYYY-MM-DD` → `29.11.2026`. */
export function germanDay(day: string): string {
  const [year, month, date] = day.split('-')
  return `${date}.${month}.${year}`
}

/** ISO timestamp → `29.11.2026 14:03` in Europe/Berlin. */
export function germanDateTime(iso: string): string {
  const local = toZonedInput(iso)
  return `${germanDay(local.slice(0, 10))} ${local.slice(11, 16)}`
}

const dayFormats = new Map<Locale, Intl.DateTimeFormat>()

/**
 * ISO timestamp → `29.11.2026 14:03` (German) or `29/11/2026 14:03`
 * (English) in Europe/Berlin – for the texts of a package, not for CSV.
 */
export function localDateTime(iso: string, locale: Locale): string {
  let format = dayFormats.get(locale)
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    })
    dayFormats.set(locale, format)
  }
  const local = toZonedInput(iso)
  return `${format.format(new Date(`${local.slice(0, 10)}T00:00:00Z`))} ${local.slice(11, 16)}`
}

const isEmpty = (value: ExportValue | undefined): value is null | undefined =>
  value === null || value === undefined || value === ''

/** A value for the workbook (typed cells, so the spreadsheet can sort and sum). */
export function xlsxCell(
  value: ExportValue | undefined,
  column: ExportColumn,
  locale: Locale = DEFAULT_LOCALE,
): Cell {
  if (isEmpty(value)) return null
  const texts = packageTexts(locale)
  switch (column.type) {
    case 'money':
      return typeof value === 'number' ? { value: value / 100, style: 'money' } : String(value)
    case 'date':
      return typeof value === 'string' ? { value: serialDate(value), style: 'date' } : null
    case 'datetime':
      return typeof value === 'string'
        ? { value: serialDate(toZonedInput(value)), style: 'datetime' }
        : null
    case 'boolean':
      return value ? texts.yes : texts.no
    case 'number':
      return typeof value === 'number' ? value : String(value)
    default:
      return typeof value === 'boolean' ? (value ? texts.yes : texts.no) : String(value)
  }
}

/**
 * A value for CSV (German number and date format in every language,
 * protected against formulas; yes/no in the caller's language).
 */
export function csvCell(
  value: ExportValue | undefined,
  column: ExportColumn,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (isEmpty(value)) return ''
  const texts = packageTexts(locale)
  switch (column.type) {
    case 'money':
      return typeof value === 'number' ? csvAmount(value) : csvText(String(value))
    case 'date':
      return typeof value === 'string' ? germanDay(value) : ''
    case 'datetime':
      return typeof value === 'string' ? germanDateTime(value) : ''
    case 'boolean':
      return value ? texts.yes : texts.no
    case 'number':
      return typeof value === 'number' ? csvNumber(value) : csvText(String(value))
    default:
      return csvText(typeof value === 'boolean' ? (value ? texts.yes : texts.no) : String(value))
  }
}

/** A value for JSON: amounts in euros, everything else as stored. */
export function jsonValue(value: ExportValue | undefined, column: ExportColumn): ExportValue {
  if (value === undefined) return null
  if (column.type === 'money' && typeof value === 'number') return value / 100
  return value
}

const COLUMN_WIDTH = { money: 14, date: 12, datetime: 17, boolean: 8, number: 10 } as const

/** One sheet for a table: bold header row, frozen, typed cells. */
export function tableSheet(
  table: ExportTable,
  name: string,
  locale: Locale = DEFAULT_LOCALE,
): Sheet {
  return {
    name,
    freeze: { rows: 1, columns: 0 },
    columnWidths: table.columns.map((column) =>
      column.type && column.type !== 'text' ? COLUMN_WIDTH[column.type] : 30,
    ),
    rows: [
      table.columns.map((column): Cell => ({ value: column.label, style: 'bold' })),
      ...table.rows.map((row) =>
        table.columns.map((column) => xlsxCell(row[column.key], column, locale)),
      ),
    ],
  }
}

/** Unique sheet names of at most 31 characters. */
export function uniqueSheetNames(titles: string[], reserved: string[] = []): string[] {
  const used = new Set(reserved)
  return titles.map((title) => {
    const base = sheetName(title)
    let name = base
    for (let index = 2; used.has(name); index++) {
      const suffix = ` (${index})`
      name = `${base.slice(0, 31 - suffix.length)}${suffix}`
    }
    used.add(name)
    return name
  })
}

/** Tables with the same id (e.g. from two sources) are kept apart in file names. */
function uniqueIds(tables: ExportTable[]): string[] {
  const used = new Set<string>()
  return tables.map((table) => {
    const base = table.id.replace(/[^\w.-]+/g, '-')
    let id = base
    for (let index = 2; used.has(id); index++) id = `${base}-${index}`
    used.add(id)
    return id
  })
}

function readme(input: PackageInput, created: string): string {
  const texts = packageTexts(input.locale)
  const intro = input.kind === 'subject' ? texts.readme.subject : texts.readme.team
  const params = {
    name: input.about.name,
    email: input.about.email ?? '',
    organization: input.organization.name,
    date: created,
    creator: input.createdBy.name,
  }
  const lines = [
    fill(intro.title, params),
    '',
    ...Object.values(intro.meta).map((line) => fill(line, params)),
    '',
    fill(intro.text, params),
    '',
    texts.readme.filesTitle,
    ...Object.values(texts.readme.files).map((line) => `- ${line}`),
    ...(input.part.attachments?.length ? [`- ${texts.readme.attachments}`] : []),
    '',
    texts.readme.tablesTitle,
    ...input.part.tables.map(
      (table) => `- ${fill(texts.readme.tableLine, { title: table.title, n: table.rows.length })}`,
    ),
    '',
  ]
  if (input.kind === 'subject') {
    lines.push(
      texts.readme.article15Title,
      ...Object.values(texts.readme.article15).map((line) => `- ${line}`),
    )
    lines.push('', texts.readme.review)
  } else {
    lines.push(
      texts.readme.notIncludedTitle,
      ...Object.values(texts.readme.notIncluded).map((line) => `- ${line}`),
    )
  }
  return `\ufeff${lines.join('\r\n')}\r\n`
}

function overviewSheet(input: PackageInput, created: string): Sheet {
  const texts = packageTexts(input.locale)
  const rows: Cell[][] = [
    [
      {
        value: input.kind === 'subject' ? texts.overview.subject : texts.overview.team,
        style: 'heading',
      },
    ],
    [texts.overview.about, input.about.name],
  ]
  if (input.about.email) rows.push([texts.overview.email, input.about.email])
  rows.push(
    [texts.overview.organization, input.organization.name],
    [texts.overview.createdAt, created],
    [texts.overview.createdBy, input.createdBy.name],
    [],
    [
      { value: texts.overview.table, style: 'bold' },
      { value: texts.overview.count, style: 'bold' },
    ],
    ...input.part.tables.map((table): Cell[] => [
      table.title,
      { value: table.rows.length, style: 'integer' },
    ]),
  )
  return { name: texts.overview.sheet, columnWidths: [44, 40], rows }
}

/** The ZIP file of a subject access or a team package. */
export function buildPackage(input: PackageInput): DownloadFile {
  const texts = packageTexts(input.locale)
  const created = localDateTime(input.createdAt.toISOString(), input.locale)
  const tables = input.part.tables
  const ids = uniqueIds(tables)
  const filled = tables
    .map((table, index) => ({ table, id: ids[index]! }))
    .filter((entry) => entry.table.rows.length)

  const overview = overviewSheet(input, created)
  const names = uniqueSheetNames(
    filled.map((entry) => entry.table.title),
    [overview.name],
  )
  const workbook = createXlsx([
    overview,
    ...filled.map((entry, index) => tableSheet(entry.table, names[index]!, input.locale)),
  ])

  const json = {
    format: PACKAGE_FORMAT,
    version: PACKAGE_VERSION,
    kind: input.kind,
    createdAt: input.createdAt.toISOString(),
    organization: input.organization,
    about: input.about,
    createdBy: input.createdBy,
    tables: tables.map((table, index) => ({
      id: ids[index],
      title: table.title,
      columns: table.columns.map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type ?? 'text',
      })),
      rows: table.rows.map((row) =>
        Object.fromEntries(
          table.columns.map((column) => [column.key, jsonValue(row[column.key], column)]),
        ),
      ),
    })),
  }

  const entries: ZipEntry[] = [
    { name: texts.files.readme, data: readme(input, created) },
    { name: texts.files.workbook, data: workbook },
    { name: texts.files.json, data: `${JSON.stringify(json, null, 2)}\n` },
    ...filled.map((entry) => ({
      name: `csv/${entry.id}.csv`,
      data: createCsv([
        entry.table.columns.map((column) => csvText(column.label)),
        ...entry.table.rows.map((row) =>
          entry.table.columns.map((column) => csvCell(row[column.key], column, input.locale)),
        ),
      ]),
    })),
    ...(input.documents ?? []).map((doc) => ({ name: doc.path, data: `\ufeff${doc.text}` })),
    ...(input.part.attachments ?? []).map((file) => ({
      name: `${texts.files.attachments}/${file.path}`,
      data: file.data,
    })),
  ]

  const day = zonedDayKey(input.createdAt)
  const prefix = input.kind === 'subject' ? texts.files.subjectPrefix : texts.files.teamPrefix
  return {
    body: createZip(entries),
    mime: ZIP_MIME,
    fileName: `${prefix}-${fileSlug(input.about.name, input.kind === 'subject' ? 'person' : 'team')}-${day}.zip`,
  }
}

/** Number of rows per table, for the preview before downloading. */
export function summarize(part: ExportPart): Array<{ id: string; title: string; count: number }> {
  return part.tables.map((table) => ({
    id: table.id,
    title: table.title,
    count: table.rows.length,
  }))
}
