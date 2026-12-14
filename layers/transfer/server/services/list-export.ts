import type { Tx } from '../../../core/server/db/client'
import { recordAudit } from '../../../core/server/services/audit'
import type { RequestContext } from '../../../core/server/services/context'
import { createCsv, CSV_MIME, csvText } from '../../../core/server/services/csv'
import type { DownloadFile } from '../../../core/server/services/download'
import { JSON_MIME } from '../../../core/server/services/download'
import { createXlsx, sheetName, XLSX_MIME } from '../../../core/server/services/xlsx'
import { invalid } from '../../../core/shared/errors'
import type { Locale } from '../../../core/shared/locale'
import { DEFAULT_LOCALE } from '../../../core/shared/locale'
import { fileSlug } from '../../../core/shared/text'
import { zonedDayKey } from '../../../core/shared/time'
import type { ListExportFormat } from '../../shared/schemas'
import { LIST_EXPORT_LIMIT } from '../../shared/schemas'
import { csvCell, jsonValue, tableSheet } from './package'
import type { ExportTable } from './sources'

/**
 * List exports (J1): one list of a module – with the filters of its page – as
 * XLSX, CSV or JSON. The module loads the rows with its own rights checks and
 * describes them as an `ExportTable` in the caller's language; this service
 * writes the file and logs the export. Built on request and not stored
 * (ADR 0021).
 */

export { LIST_EXPORT_LIMIT }
/** Load `LIST_EXPORT_LIMIT + 1` rows to notice a list that is too long. */
export const LIST_EXPORT_FETCH = LIST_EXPORT_LIMIT + 1
export const LIST_FORMAT = 'gruendungsplattform.list'
export const LIST_EXPORTED_ACTION = 'transfer.list.exported'

/** Filters as codes and ids (no free text in the audit trail). */
export type ListFilters = Record<string, string | boolean | undefined>

export function buildListFile(
  table: ExportTable,
  format: ListExportFormat,
  createdAt: Date,
  filters: ListFilters = {},
  locale: Locale = DEFAULT_LOCALE,
): DownloadFile {
  const base = `${fileSlug(table.title, 'liste')}-${zonedDayKey(createdAt)}`
  if (format === 'csv') {
    return {
      body: createCsv([
        table.columns.map((column) => csvText(column.label)),
        ...table.rows.map((row) =>
          table.columns.map((column) => csvCell(row[column.key], column, locale)),
        ),
      ]),
      mime: CSV_MIME,
      fileName: `${base}.csv`,
    }
  }
  if (format === 'json') {
    const json = {
      format: LIST_FORMAT,
      version: 1,
      list: table.id,
      title: table.title,
      createdAt: createdAt.toISOString(),
      filters: Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== undefined),
      ),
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
    }
    return {
      body: Buffer.from(`${JSON.stringify(json, null, 2)}\n`),
      mime: JSON_MIME,
      fileName: `${base}.json`,
    }
  }
  return {
    body: createXlsx([tableSheet(table, sheetName(table.title), locale)]),
    mime: XLSX_MIME,
    fileName: `${base}.xlsx`,
  }
}

/**
 * Writes the file for a list the caller has loaded (with `LIST_EXPORT_FETCH`
 * as limit) and logs the export with list id, format, filters and row count.
 */
export async function exportList(
  db: Tx,
  ctx: RequestContext,
  input: { table: ExportTable; format: ListExportFormat; filters?: ListFilters },
  now = new Date(),
): Promise<DownloadFile> {
  const { table, format, filters = {} } = input
  if (table.rows.length > LIST_EXPORT_LIMIT) {
    throw invalid('export_too_large', { limit: LIST_EXPORT_LIMIT })
  }
  const file = buildListFile(table, format, now, filters, ctx.locale)
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: LIST_EXPORTED_ACTION,
    entityType: 'list',
    meta: { list: table.id, format, rows: table.rows.length, filters },
  })
  return file
}
