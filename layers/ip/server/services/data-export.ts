import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, eq } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { ipDeadline, ipDocument, ipRight } from '../db/schema'

/**
 * Industrial property rights in the subject access and the team package
 * (ADR 0021): rights, deadlines and the details of documents. The documents
 * themselves are not packed – they can be large and are downloaded one by
 * one on the right's page. Texts in the language of the caller (M7).
 */
const messages = localized({ de, en })
type Texts = ReturnType<typeof messages>['ip']

/** "1250.00" → 125000 cents. */
const cents = (value: string | null) => (value === null ? null : Math.round(Number(value) * 100))

const rightColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => {
  const t = text.rights
  return [
    ...(withTeam ? [{ key: 'team', label: t.team }] : []),
    { key: 'title', label: t.rightTitle },
    { key: 'kind', label: t.kind },
    { key: 'status', label: t.status },
    { key: 'applicant', label: t.applicant },
    { key: 'office', label: t.office },
    { key: 'applicationNumber', label: t.applicationNumber },
    { key: 'filingDate', label: t.filingDate, type: 'date' as const },
    { key: 'priorityDate', label: t.priorityDate, type: 'date' as const },
    { key: 'publicationDate', label: t.publicationDate, type: 'date' as const },
    { key: 'grantDate', label: t.grantDate, type: 'date' as const },
    { key: 'costsTotal', label: t.costsTotal, type: 'money' as const },
    { key: 'notes', label: t.notes },
    { key: 'ftoNotes', label: t.ftoNotes },
    { key: 'createdAt', label: t.createdAt, type: 'datetime' as const },
  ]
}

const deadlineColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => {
  const t = text.deadlines
  return [
    ...(withTeam ? [{ key: 'team', label: t.team }] : []),
    { key: 'right', label: t.right },
    { key: 'title', label: t.deadlineTitle },
    { key: 'dueDate', label: t.dueDate, type: 'date' as const },
    { key: 'note', label: t.note },
    { key: 'reminderDays', label: t.reminderDays },
    { key: 'done', label: t.done, type: 'boolean' as const },
    { key: 'doneAt', label: t.doneAt, type: 'datetime' as const },
  ]
}

const documentColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => {
  const t = text.documents
  return [
    ...(withTeam ? [{ key: 'team', label: t.team }] : []),
    { key: 'right', label: t.right },
    { key: 'name', label: t.name },
    { key: 'mime', label: t.mime },
    { key: 'sizeBytes', label: t.sizeBytes, type: 'number' as const },
    { key: 'uploadedBy', label: t.uploadedBy },
    { key: 'uploadedAt', label: t.uploadedAt, type: 'datetime' as const },
  ]
}

async function load(db: Tx, rights: SQL, deadlines: SQL, documents: SQL) {
  const rightRows = await db
    .select({ right: ipRight, teamName: team.name })
    .from(ipRight)
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(rights)
    .orderBy(asc(team.name), asc(ipRight.title), asc(ipRight.id))
  const deadlineRows = await db
    .select({ deadline: ipDeadline, rightTitle: ipRight.title, teamName: team.name })
    .from(ipDeadline)
    .innerJoin(ipRight, eq(ipRight.id, ipDeadline.rightId))
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(deadlines)
    .orderBy(asc(ipDeadline.dueDate), asc(ipDeadline.id))
  const documentRows = await db
    .select({
      document: ipDocument,
      rightTitle: ipRight.title,
      teamName: team.name,
      uploadedByName: user.name,
    })
    .from(ipDocument)
    .innerJoin(ipRight, eq(ipRight.id, ipDocument.rightId))
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .leftJoin(user, eq(user.id, ipDocument.uploadedBy))
    .where(documents)
    .orderBy(asc(ipRight.title), asc(ipDocument.name), asc(ipDocument.id))
  return { rightRows, deadlineRows, documentRows }
}

function tables(
  loaded: Awaited<ReturnType<typeof load>>,
  titles: { rights: string; deadlines: string; documents: string },
  withTeam: boolean,
  locale: Locale,
): ExportTable[] {
  const ip = messages(locale).ip
  return [
    {
      id: 'ip.rights',
      title: titles.rights,
      columns: rightColumns(ip.export, withTeam),
      rows: loaded.rightRows.map(({ right, teamName }) => ({
        team: teamName,
        title: right.title,
        kind: ip.kinds[right.kind],
        status: ip.statuses[right.status],
        applicant: right.applicant,
        office: right.office,
        applicationNumber: right.applicationNumber,
        filingDate: right.filingDate,
        priorityDate: right.priorityDate,
        publicationDate: right.publicationDate,
        grantDate: right.grantDate,
        costsTotal: cents(right.costsTotal),
        notes: right.notes,
        ftoNotes: right.ftoNotes,
        createdAt: right.createdAt.toISOString(),
      })),
    },
    {
      id: 'ip.deadlines',
      title: titles.deadlines,
      columns: deadlineColumns(ip.export, withTeam),
      rows: loaded.deadlineRows.map(({ deadline, rightTitle, teamName }) => ({
        team: teamName,
        right: rightTitle,
        title: deadline.title,
        dueDate: deadline.dueDate,
        note: deadline.note,
        reminderDays: deadline.reminderDays.join(', '),
        done: deadline.done,
        doneAt: deadline.doneAt?.toISOString() ?? null,
      })),
    },
    {
      id: 'ip.documents',
      title: titles.documents,
      columns: documentColumns(ip.export, withTeam),
      rows: loaded.documentRows.map(({ document, rightTitle, teamName, uploadedByName }) => ({
        team: teamName,
        right: rightTitle,
        name: document.name,
        mime: document.mime,
        sizeBytes: document.sizeBytes,
        uploadedBy: uploadedByName,
        uploadedAt: document.uploadedAt.toISOString(),
      })),
    },
  ]
}

export const ipExportSource: ExportSource = {
  id: 'ip',
  moduleId: 'ip',
  subjectColumns: ['ip_right.created_by', 'ip_deadline.created_by', 'ip_document.uploaded_by'],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    const loaded = await load(
      db,
      eq(ipRight.createdBy, subject.userId),
      eq(ipDeadline.createdBy, subject.userId),
      eq(ipDocument.uploadedBy, subject.userId),
    )
    const text = messages(ctx.locale).ip.export
    return {
      tables: tables(
        loaded,
        {
          rights: text.rights.titleCreated,
          deadlines: text.deadlines.titleCreated,
          documents: text.documents.titleUploaded,
        },
        true,
        ctx.locale,
      ),
    }
  },
  async team(db, ctx, teamId) {
    if (!ctx.can('ip.right.read', { teamId })) return { tables: [] }
    const loaded = await load(
      db,
      eq(ipRight.teamId, teamId),
      eq(ipRight.teamId, teamId),
      eq(ipRight.teamId, teamId),
    )
    const text = messages(ctx.locale).ip.export
    return {
      tables: tables(
        loaded,
        {
          rights: text.rights.title,
          deadlines: text.deadlines.title,
          documents: text.documents.title,
        },
        false,
        ctx.locale,
      ),
    }
  },
}
