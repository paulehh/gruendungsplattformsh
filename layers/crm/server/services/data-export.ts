import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, eq, inArray } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import {
  crmAppointment,
  crmCalendarFeed,
  crmConsultationRequest,
  crmDigestDelivery,
  crmDigestOptOut,
  crmNote,
  crmNoteLink,
} from '../db/schema'
import { listAppointments } from './appointments'
import { consultationReasonLabel } from './consultation-reasons'
import { listConsultations } from './consultations'
import { listNotes } from './notes'

/**
 * What the CRM contributes to the subject access and the team package
 * (ADR 0021). Registered by `server/plugins/data-export.ts`. Texts in the
 * language of the caller (M7).
 */
const messages = localized({ de, en })

type AppointmentKind = keyof typeof de.crm.appointments.kind
type ConsultationSource = keyof typeof de.crm.consultations.source
type ConsultationStatus = keyof typeof de.crm.consultations.status

const iso = (value: Date | null) => value?.toISOString() ?? null

/** Links of a note as one cell (N1): "Title: https://…" per line. */
const linksCell = (links: ReadonlyArray<{ title: string; url: string }>) =>
  links.map((entry) => `${entry.title}: ${entry.url}`).join('\n')

async function linksOfNotes(db: Tx, noteIds: string[]) {
  const byNote = new Map<string, Array<{ title: string; url: string }>>()
  if (!noteIds.length) return byNote
  const rows = await db
    .select({ noteId: crmNoteLink.noteId, title: crmNoteLink.title, url: crmNoteLink.url })
    .from(crmNoteLink)
    .where(inArray(crmNoteLink.noteId, noteIds))
    .orderBy(asc(crmNoteLink.createdAt), asc(crmNoteLink.id))
  for (const row of rows) byNote.set(row.noteId, [...(byNote.get(row.noteId) ?? []), row])
  return byNote
}

export function appointmentTable(
  id: string,
  title: string,
  rows: Array<{
    teamName: string | null
    title: string
    kind: AppointmentKind
    startsAt: string
    endsAt: string | null
    location: string
    description: string
    visibleToTeam: boolean
  }>,
  withTeam: boolean,
  locale: Locale,
): ExportTable {
  const crm = messages(locale).crm
  const t = crm.export.appointments
  return {
    id,
    title,
    columns: [
      ...(withTeam ? [{ key: 'team', label: t.team }] : []),
      { key: 'title', label: t.appointmentTitle },
      { key: 'kind', label: t.kind },
      { key: 'startsAt', label: t.startsAt, type: 'datetime' },
      { key: 'endsAt', label: t.endsAt, type: 'datetime' },
      { key: 'location', label: t.location },
      { key: 'description', label: t.description },
      { key: 'visibleToTeam', label: t.visibleToTeam, type: 'boolean' },
    ],
    rows: rows.map((row) => ({
      team: row.teamName,
      title: row.title,
      kind: crm.appointments.kind[row.kind],
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      location: row.location,
      description: row.description,
      visibleToTeam: row.visibleToTeam,
    })),
  }
}

export function consultationTable(
  title: string,
  rows: Array<{
    teamName: string
    requestedByName: string | null
    reason: string
    summary: string
    source: ConsultationSource
    status: ConsultationStatus
    createdAt: string
    resolvedAt: string | null
  }>,
  locale: Locale,
): ExportTable {
  const crm = messages(locale).crm
  const t = crm.export.consultations
  return {
    id: 'crm.consultations',
    title,
    columns: [
      { key: 'team', label: t.team },
      { key: 'requestedBy', label: t.requestedBy },
      { key: 'reason', label: t.reason },
      { key: 'summary', label: t.summary },
      { key: 'source', label: t.source },
      { key: 'status', label: t.status },
      { key: 'createdAt', label: t.createdAt, type: 'datetime' },
      { key: 'resolvedAt', label: t.resolvedAt, type: 'datetime' },
    ],
    rows: rows.map((row) => ({
      team: row.teamName,
      requestedBy: row.requestedByName,
      reason: consultationReasonLabel(row.reason, locale),
      summary: row.summary,
      source: crm.consultations.source[row.source],
      status: crm.consultations.status[row.status],
      createdAt: row.createdAt,
      resolvedAt: row.resolvedAt,
    })),
  }
}

async function subjectTables(
  db: Tx,
  userId: string,
  teamIds: string[],
  locale: Locale,
): Promise<ExportTable[]> {
  const text = messages(locale).crm.export
  const author = alias(user, 'author')
  const authored = await db
    .select({ note: crmNote, teamName: team.name })
    .from(crmNote)
    .innerJoin(team, eq(team.id, crmNote.teamId))
    .where(eq(crmNote.authorId, userId))
    .orderBy(asc(crmNote.createdAt), asc(crmNote.id))
  // Internal notes about the person's teams concern the person as well (Art. 15).
  const about = teamIds.length
    ? await db
        .select({ note: crmNote, teamName: team.name, authorName: author.name })
        .from(crmNote)
        .innerJoin(team, eq(team.id, crmNote.teamId))
        .leftJoin(author, eq(author.id, crmNote.authorId))
        .where(inArray(crmNote.teamId, teamIds))
        .orderBy(asc(crmNote.createdAt), asc(crmNote.id))
    : []
  const aboutLinks = await linksOfNotes(
    db,
    about.map(({ note }) => note.id),
  )
  // Links to files the person attached to notes (N1), also to notes of others.
  const linksAdded = await db
    .select({ link: crmNoteLink, teamName: team.name, noteCreatedAt: crmNote.createdAt })
    .from(crmNoteLink)
    .innerJoin(crmNote, eq(crmNote.id, crmNoteLink.noteId))
    .innerJoin(team, eq(team.id, crmNote.teamId))
    .where(eq(crmNoteLink.createdBy, userId))
    .orderBy(asc(crmNoteLink.createdAt), asc(crmNoteLink.id))
  const appointments = await db
    .select({ appointment: crmAppointment, teamName: team.name })
    .from(crmAppointment)
    .leftJoin(team, eq(team.id, crmAppointment.teamId))
    .where(eq(crmAppointment.createdBy, userId))
    .orderBy(asc(crmAppointment.startsAt), asc(crmAppointment.id))
  const requester = alias(user, 'requester')
  const consultations = await db
    .select({
      request: crmConsultationRequest,
      teamName: team.name,
      requestedByName: requester.name,
    })
    .from(crmConsultationRequest)
    .innerJoin(team, eq(team.id, crmConsultationRequest.teamId))
    .leftJoin(requester, eq(requester.id, crmConsultationRequest.requestedBy))
    .where(eq(crmConsultationRequest.requestedBy, userId))
    .orderBy(asc(crmConsultationRequest.createdAt), asc(crmConsultationRequest.id))
  const feeds = await db.select().from(crmCalendarFeed).where(eq(crmCalendarFeed.userId, userId))
  const deliveries = await db
    .select()
    .from(crmDigestDelivery)
    .where(eq(crmDigestDelivery.userId, userId))
    .orderBy(asc(crmDigestDelivery.week), asc(crmDigestDelivery.id))
  const optOuts = await db.select().from(crmDigestOptOut).where(eq(crmDigestOptOut.userId, userId))

  return [
    {
      id: 'crm.notes_authored',
      title: text.notesAuthored.title,
      columns: [
        { key: 'team', label: text.notesAuthored.team },
        { key: 'body', label: text.notesAuthored.body },
        { key: 'createdAt', label: text.notesAuthored.createdAt, type: 'datetime' },
      ],
      rows: authored.map(({ note, teamName }) => ({
        team: teamName,
        body: note.body,
        createdAt: iso(note.createdAt),
      })),
    },
    {
      id: 'crm.notes_about_teams',
      title: text.notesAbout.title,
      columns: [
        { key: 'team', label: text.notesAbout.team },
        { key: 'author', label: text.notesAbout.author },
        { key: 'body', label: text.notesAbout.body },
        { key: 'links', label: text.notes.links },
        { key: 'createdAt', label: text.notesAbout.createdAt, type: 'datetime' },
      ],
      rows: about
        .filter(({ note }) => note.authorId !== userId)
        .map(({ note, teamName, authorName }) => ({
          team: teamName,
          author: authorName,
          body: note.body,
          links: linksCell(aboutLinks.get(note.id) ?? []),
          createdAt: iso(note.createdAt),
        })),
    },
    {
      id: 'crm.note_links',
      title: text.noteLinks.title,
      columns: [
        { key: 'team', label: text.noteLinks.team },
        { key: 'note', label: text.noteLinks.note, type: 'datetime' },
        { key: 'title', label: text.noteLinks.linkTitle },
        { key: 'url', label: text.noteLinks.url },
        { key: 'createdAt', label: text.noteLinks.createdAt, type: 'datetime' },
      ],
      rows: linksAdded.map(({ link, teamName, noteCreatedAt }) => ({
        team: teamName,
        note: iso(noteCreatedAt),
        title: link.title,
        url: link.url,
        createdAt: iso(link.createdAt),
      })),
    },
    appointmentTable(
      'crm.appointments',
      text.appointments.titleAuthored,
      appointments.map(({ appointment, teamName }) => ({
        ...appointment,
        teamName,
        startsAt: appointment.startsAt.toISOString(),
        endsAt: iso(appointment.endsAt),
      })),
      true,
      locale,
    ),
    consultationTable(
      text.consultations.title,
      consultations.map(({ request, teamName, requestedByName }) => ({
        ...request,
        teamName,
        requestedByName,
        createdAt: request.createdAt.toISOString(),
        resolvedAt: iso(request.resolvedAt),
      })),
      locale,
    ),
    {
      id: 'crm.calendar_feed',
      title: text.calendarFeed.title,
      columns: [
        { key: 'createdAt', label: text.calendarFeed.createdAt, type: 'datetime' },
        { key: 'lastUsedAt', label: text.calendarFeed.lastUsedAt, type: 'datetime' },
      ],
      // Never the token hash.
      rows: feeds.map((feed) => ({
        createdAt: iso(feed.createdAt),
        lastUsedAt: iso(feed.lastUsedAt),
      })),
    },
    {
      id: 'crm.digest_deliveries',
      title: text.digestDeliveries.title,
      columns: [
        { key: 'week', label: text.digestDeliveries.week, type: 'date' },
        { key: 'createdAt', label: text.digestDeliveries.createdAt, type: 'datetime' },
      ],
      rows: deliveries.map((row) => ({ week: row.week, createdAt: iso(row.createdAt) })),
    },
    {
      id: 'crm.digest_opt_out',
      title: text.digestOptOut.title,
      columns: [{ key: 'createdAt', label: text.digestOptOut.createdAt, type: 'datetime' }],
      rows: optOuts.map((row) => ({ createdAt: iso(row.createdAt) })),
    },
  ]
}

export const crmExportSource: ExportSource = {
  id: 'crm',
  moduleId: 'crm',
  auditLabels: { de: de.audit.actions, en: en.audit.actions },
  subjectColumns: [
    'crm_note.author_id',
    'crm_note_link.created_by',
    'crm_appointment.created_by',
    'crm_consultation_request.requested_by',
    'crm_calendar_feed.user_id',
    'crm_digest_delivery.user_id',
    'crm_digest_opt_out.user_id',
  ],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    return { tables: await subjectTables(db, subject.userId, subject.teamIds, ctx.locale) }
  },
  async team(db, ctx, teamId) {
    const text = messages(ctx.locale).crm.export
    const tables: ExportTable[] = []
    if (ctx.can('crm.appointment.read', { teamId })) {
      // Founders get only the appointments released for their team.
      const appointments = await listAppointments(db, ctx, { teamId, limit: 100_000 })
      tables.push(
        appointmentTable(
          'crm.appointments',
          text.appointments.title,
          appointments,
          false,
          ctx.locale,
        ),
      )
    }
    if (ctx.can('crm.consultation.read', { teamId })) {
      tables.push(
        consultationTable(
          text.consultations.title,
          await listConsultations(db, ctx, { teamId }),
          ctx.locale,
        ),
      )
    }
    if (ctx.can('crm.note.read', { teamId })) {
      const notes = await listNotes(db, ctx, teamId)
      tables.push({
        id: 'crm.notes',
        title: text.notes.title,
        columns: [
          { key: 'author', label: text.notes.author },
          { key: 'body', label: text.notes.body },
          { key: 'links', label: text.notes.links },
          { key: 'createdAt', label: text.notes.createdAt, type: 'datetime' },
        ],
        rows: [...notes].reverse().map((note) => ({
          author: note.authorName,
          body: note.body,
          links: linksCell(note.links),
          createdAt: note.createdAt,
        })),
      })
    }
    return { tables }
  },
}
