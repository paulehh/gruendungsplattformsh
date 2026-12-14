import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { Locale } from '../../../core/shared/locale'
import { DEFAULT_LOCALE } from '../../../core/shared/locale'
import { ForbiddenError } from '../../../core/shared/policy'

/**
 * Extension point of the transfer module (ADR 0013, ADR 0021): every module
 * that stores data about people or teams registers an export source. The
 * subject access (Art. 15 GDPR) and the team package collect from all of
 * them; transfer itself never reads another module's tables.
 *
 * Sources run inside the caller's tenant transaction and check rights
 * themselves: `subject` calls `assertSubjectAccess(ctx)`, `team` returns only
 * what `ctx` may read for that team. Titles, column labels and coded values
 * are written in the language of the person who asks (`ctx.locale`, M7);
 * what people entered (names, notes, titles) stays as it is.
 */

export type ExportValue = string | number | boolean | null

/**
 * How a value is written. `date` is `YYYY-MM-DD`, `datetime` an ISO
 * timestamp, `money` a number of cents. Everything else is text or a number.
 */
export type ExportColumnType = 'text' | 'number' | 'money' | 'date' | 'datetime' | 'boolean'

export interface ExportColumn {
  key: string
  /** Column title in the language of the caller (`ctx.locale`, from the module's language files). */
  label: string
  type?: ExportColumnType
}

export interface ExportTable {
  /** Stable id `<module>.<entity>` – also the file name in the package. */
  id: string
  /** Title of the table in the language of the caller (`ctx.locale`). */
  title: string
  columns: ExportColumn[]
  rows: Array<Record<string, ExportValue>>
}

/** A file that goes into the package as it is (e.g. the finance workbook). */
export interface ExportAttachment {
  /** Path inside the package, ASCII, e.g. `finanzen/finanzplanung.xlsx`. */
  path: string
  data: Buffer
}

export interface ExportPart {
  tables: ExportTable[]
  attachments?: ExportAttachment[]
}

/** The person a subject access is about. */
export interface ExportSubject {
  userId: string
  name: string
  email: string
  /** Teams of the organization the person belongs to. */
  teamIds: string[]
}

/** Nested labels like `audit.actions` in a language file: `{ crm: { calendar_feed: { created: '…' } } }`. */
export interface AuditLabels {
  [key: string]: string | AuditLabels
}

export interface ExportSource {
  id: string
  /** Module that owns the data. */
  moduleId: string
  /**
   * Labels of the audit action codes the module writes (`audit.actions` of
   * its language files, one set per language), so the subject access can
   * name every logged action in the language of the caller.
   */
  auditLabels?: Record<Locale, AuditLabels>
  /**
   * Columns referencing a person that this source discloses in a subject
   * access, as `<table>.<column>`. A unit test checks that every foreign key
   * to `user` in every schema is covered by some source.
   */
  subjectColumns: readonly string[]
  /** Everything stored about the person. Call `assertSubjectAccess(ctx)` first. */
  subject?(db: Tx, ctx: RequestContext, subject: ExportSubject): Promise<ExportPart>
  /** Everything about the team that `ctx` may read. */
  team?(db: Tx, ctx: RequestContext, teamId: string): Promise<ExportPart>
}

export const SUBJECT_ACCESS_ACTION = 'transfer.subject_access.run'
export const TEAM_EXPORT_ACTION = 'transfer.team_export.run'

/** Throws unless the caller may create a subject access (admins). */
export function assertSubjectAccess(ctx: RequestContext): void {
  if (!ctx.canAccess(SUBJECT_ACCESS_ACTION)) throw new ForbiddenError(SUBJECT_ACCESS_ACTION)
}

const sources = new Map<string, ExportSource>()

export function registerExportSource(source: ExportSource): void {
  sources.set(source.id, source)
}

/**
 * Order of the areas in a package: the core first, then roughly the order of
 * the navigation; other modules follow alphabetically. Independent of the
 * order in which the plugins registered.
 */
const SOURCE_ORDER = [
  'core',
  'crm',
  'readiness',
  'canvas',
  'ip',
  'leads',
  'finance',
  'news',
  'knowledge',
  'assistant',
  'admin',
]

const rank = (source: ExportSource) => {
  const index = SOURCE_ORDER.indexOf(source.moduleId)
  return index === -1 ? SOURCE_ORDER.length : index
}

export function listExportSources(): ExportSource[] {
  return [...sources.values()].sort(
    (a, b) => rank(a) - rank(b) || a.moduleId.localeCompare(b.moduleId) || a.id.localeCompare(b.id),
  )
}

/** Label of a code from nested labels (`a.b.c`); the code itself when unknown. */
export function labelOf(labels: AuditLabels | Record<string, string>, code: string): string {
  let node: string | AuditLabels | undefined = labels
  for (const part of code.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined
  }
  return typeof node === 'string' ? node : code
}

function mergeLabels(target: AuditLabels, source: AuditLabels): AuditLabels {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key]
    target[key] =
      typeof value === 'object' && typeof existing === 'object'
        ? mergeLabels({ ...existing }, value)
        : typeof value === 'object'
          ? mergeLabels({}, value)
          : value
  }
  return target
}

/**
 * Audit labels of all registered sources in one language, merged; a label
 * missing in that language falls back to German.
 */
export function listAuditLabels(locale: Locale): AuditLabels {
  return listExportSources().reduce<AuditLabels>((all, source) => {
    if (!source.auditLabels) return all
    const merged = mergeLabels(all, source.auditLabels[DEFAULT_LOCALE])
    return locale === DEFAULT_LOCALE ? merged : mergeLabels(merged, source.auditLabels[locale])
  }, {})
}

/** For tests: start from an empty registry. */
export function clearExportSources(): void {
  sources.clear()
}

function merge(parts: ExportPart[]): ExportPart {
  return {
    tables: parts.flatMap((part) => part.tables),
    attachments: parts.flatMap((part) => part.attachments ?? []),
  }
}

/**
 * Collects everything about a person. Includes modules that are switched
 * off: their data still exists and is part of the access (Art. 15 GDPR).
 */
export async function collectSubject(
  db: Tx,
  ctx: RequestContext,
  subject: ExportSubject,
): Promise<ExportPart> {
  assertSubjectAccess(ctx)
  const parts: ExportPart[] = []
  for (const source of listExportSources()) {
    if (source.subject) parts.push(await source.subject(db, ctx, subject))
  }
  return merge(parts)
}

/** Collects the package of one team from all sources of enabled modules. */
export async function collectTeam(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<ExportPart> {
  ctx.authorize(TEAM_EXPORT_ACTION, { teamId })
  const parts: ExportPart[] = []
  for (const source of listExportSources()) {
    if (!source.team || !ctx.isModuleEnabled(source.moduleId)) continue
    parts.push(await source.team(db, ctx, teamId))
  }
  return merge(parts)
}
