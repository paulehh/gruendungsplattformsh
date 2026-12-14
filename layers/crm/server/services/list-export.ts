import type { ExportTable } from '../../../transfer/server/services/sources'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { DownloadFile } from '../../../core/server/services/download'
import { exportList, LIST_EXPORT_FETCH } from '../../../transfer/server/services/list-export'
import coreDe from '../../../core/i18n/locales/de.json'
import coreEn from '../../../core/i18n/locales/en.json'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type {
  AppointmentExportQuery,
  ConsultationExportQuery,
  CrmTeamRow,
  TeamExportQuery,
} from '../../shared/schemas'
import { listAppointments } from './appointments'
import { listConsultations } from './consultations'
import { appointmentTable, consultationTable } from './data-export'
import { selectTeamTableRows } from './teams'

/**
 * List exports of the CRM (J1): the team table, the appointments of the
 * calendar and the consultation requests, each with the filters of its page
 * and only with what the caller may read. Files and audit entry come from
 * `transfer` (ADR 0021). Titles and columns in the language of the caller (M7).
 */
const messages = localized({ de, en })
const coreMessages = localized({ de: coreDe, en: coreEn })

export function teamListTable(rows: CrmTeamRow[], locale: Locale): ExportTable {
  const t = messages(locale).crm.listExport.teams
  const teamStatus = coreMessages(locale).core.teamStatus
  return {
    id: 'crm.teams',
    title: t.title,
    columns: [
      { key: 'name', label: t.name },
      { key: 'tagline', label: t.tagline },
      { key: 'phase', label: t.phase },
      { key: 'university', label: t.university },
      { key: 'leadAdvisor', label: t.leadAdvisor },
      { key: 'status', label: t.status },
      { key: 'memberCount', label: t.memberCount, type: 'number' },
      { key: 'openTaskCount', label: t.openTaskCount, type: 'number' },
      { key: 'createdAt', label: t.createdAt, type: 'datetime' },
    ],
    rows: rows.map((row) => ({
      name: row.name,
      tagline: row.tagline,
      phase: row.phaseName,
      university: row.universityName,
      leadAdvisor: row.leadAdvisorName,
      status: teamStatus[row.status],
      memberCount: row.memberCount,
      openTaskCount: row.openTaskCount,
      createdAt: row.createdAt,
    })),
  }
}

export async function exportTeamList(
  db: Tx,
  ctx: RequestContext,
  query: TeamExportQuery,
): Promise<DownloadFile> {
  ctx.authorize('crm.board.read')
  const rows = await selectTeamTableRows(db, query, { limit: LIST_EXPORT_FETCH, offset: 0 })
  return exportList(db, ctx, {
    table: teamListTable(rows, ctx.locale),
    format: query.format,
    // The search term is free text: the audit trail only notes that there was one.
    filters: {
      search: Boolean(query.q),
      phaseId: query.phaseId,
      status: query.status,
      sort: query.sort,
      order: query.order,
    },
  })
}

export async function exportAppointmentList(
  db: Tx,
  ctx: RequestContext,
  query: AppointmentExportQuery,
): Promise<DownloadFile> {
  // Rights, team scope and the founders' "released only" rule come from the list.
  const appointments = await listAppointments(db, ctx, {
    from: query.from,
    to: query.to,
    teamId: query.teamId,
    limit: LIST_EXPORT_FETCH,
  })
  return exportList(db, ctx, {
    table: appointmentTable(
      'crm.appointments',
      messages(ctx.locale).crm.listExport.appointments.title,
      appointments,
      true,
      ctx.locale,
    ),
    format: query.format,
    filters: { from: query.from, to: query.to, teamId: query.teamId },
  })
}

export async function exportConsultationList(
  db: Tx,
  ctx: RequestContext,
  query: ConsultationExportQuery,
): Promise<DownloadFile> {
  const requests = await listConsultations(db, ctx, {
    status: query.status,
    pending: query.pending === 'true',
    teamId: query.teamId,
  })
  return exportList(db, ctx, {
    table: consultationTable(
      messages(ctx.locale).crm.listExport.consultations.title,
      requests,
      ctx.locale,
    ),
    format: query.format,
    filters: { status: query.status, pending: query.pending === 'true', teamId: query.teamId },
  })
}
