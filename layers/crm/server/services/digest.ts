import { and, asc, count, eq, gte, isNotNull, lte, max } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { task, team } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { teamCondition } from '../../../core/server/services/teams'
import { daysBetween, fromZonedInput, todayKey, zonedDayKey } from '../../../core/shared/time'
import type { DigestDto } from '../../shared/digest'
import { digestPeriod, findStandstill, mergeProgress } from '../../shared/digest'
import { crmAppointment, crmDigestOptOut, crmNote } from '../db/schema'
import { listAppointments } from './appointments'
import { listCalendarEntries } from './calendar-sources'
import { listConsultations } from './consultations'

/**
 * Extension point of the weekly digest (H8): modules above the CRM report
 * progress (counts per team and kind, label `crm.digest.kinds.<kind>` – the
 * module adds the label to its own de.json) and the latest activity per team
 * (for standstill). Upcoming deadlines come from the calendar sources.
 *
 * Both run in the caller's tenant transaction and MUST check the caller's
 * rights themselves (return `[]` without the module's read permission).
 */
export interface DigestSource {
  id: string
  /** Module that owns the data; the source is skipped when the module is switched off. */
  moduleId: string
  progress?(
    db: Tx,
    ctx: RequestContext,
    since: Date,
  ): Promise<Array<{ teamId: string; kind: string; count: number }>>
  lastActivity?(db: Tx, ctx: RequestContext): Promise<Array<{ teamId: string; at: Date }>>
}

const sources = new Map<string, DigestSource>()

export function registerDigestSource(source: DigestSource): void {
  sources.set(source.id, source)
}

type Counted = { teamId: string | null; n: number }
const counted = (kind: string, rows: Counted[]) =>
  rows.flatMap((row) => (row.teamId ? [{ teamId: row.teamId, kind, count: row.n }] : []))
const latest = (rows: Array<{ teamId: string | null; at: Date | null }>) =>
  rows.flatMap((row) => (row.teamId && row.at ? [{ teamId: row.teamId, at: row.at }] : []))

/** The CRM's own data and the core tasks: tasks done, notes written, consultations held. */
const crmSource: DigestSource = {
  id: 'crm.core',
  moduleId: 'crm',
  async progress(db, ctx, since) {
    const now = new Date()
    const rows: Array<{ teamId: string; kind: string; count: number }> = []
    if (ctx.canAccess('core.task.read')) {
      const scope = ctx.teamScope('core.task.read')
      rows.push(
        ...counted(
          'tasks_done',
          await db
            .select({ teamId: task.teamId, n: count() })
            .from(task)
            .where(
              and(
                teamCondition(scope, task.teamId),
                eq(task.status, 'done'),
                gte(task.completedAt, since),
              ),
            )
            .groupBy(task.teamId),
        ),
      )
    }
    if (ctx.canAccess('crm.note.read')) {
      const scope = ctx.teamScope('crm.note.read')
      rows.push(
        ...counted(
          'notes',
          await db
            .select({ teamId: crmNote.teamId, n: count() })
            .from(crmNote)
            .where(and(teamCondition(scope, crmNote.teamId), gte(crmNote.createdAt, since)))
            .groupBy(crmNote.teamId),
        ),
      )
    }
    if (ctx.canAccess('crm.appointment.read')) {
      const scope = ctx.teamScope('crm.appointment.read')
      rows.push(
        ...counted(
          'consultations_held',
          await db
            .select({ teamId: crmAppointment.teamId, n: count() })
            .from(crmAppointment)
            .where(
              and(
                teamCondition(scope, crmAppointment.teamId),
                eq(crmAppointment.kind, 'consultation'),
                gte(crmAppointment.startsAt, since),
                lte(crmAppointment.startsAt, now),
              ),
            )
            .groupBy(crmAppointment.teamId),
        ),
      )
    }
    return rows
  },
  async lastActivity(db, ctx) {
    const rows: Array<{ teamId: string; at: Date }> = []
    if (ctx.canAccess('core.task.read')) {
      rows.push(
        ...latest(
          await db
            .select({ teamId: task.teamId, at: max(task.updatedAt) })
            .from(task)
            .where(teamCondition(ctx.teamScope('core.task.read'), task.teamId))
            .groupBy(task.teamId),
        ),
      )
    }
    if (ctx.canAccess('crm.note.read')) {
      rows.push(
        ...latest(
          await db
            .select({ teamId: crmNote.teamId, at: max(crmNote.createdAt) })
            .from(crmNote)
            .where(teamCondition(ctx.teamScope('crm.note.read'), crmNote.teamId))
            .groupBy(crmNote.teamId),
        ),
      )
    }
    if (ctx.canAccess('crm.appointment.read')) {
      rows.push(
        ...latest(
          await db
            .select({ teamId: crmAppointment.teamId, at: max(crmAppointment.startsAt) })
            .from(crmAppointment)
            .where(
              and(
                teamCondition(ctx.teamScope('crm.appointment.read'), crmAppointment.teamId),
                isNotNull(crmAppointment.teamId),
                lte(crmAppointment.startsAt, new Date()),
              ),
            )
            .groupBy(crmAppointment.teamId),
        ),
      )
    }
    return rows
  },
}

/**
 * The digest as the person sees it: only teams, requests and dates they may
 * see. Used by the page and – with the recipient's own context – by the
 * weekly e-mail.
 */
export async function buildDigest(
  db: Tx,
  ctx: RequestContext,
  today: string = todayKey(),
): Promise<DigestDto> {
  ctx.authorize('crm.digest.read')
  const { since, until } = digestPeriod(today)
  const sinceAt = fromZonedInput(since)

  const teams = await db
    .select({ id: team.id, name: team.name, createdAt: team.createdAt })
    .from(team)
    .where(and(teamCondition(ctx.teamScope('core.team.read'), team.id), eq(team.status, 'active')))
    .orderBy(asc(team.name), asc(team.id))
  const names = new Map(teams.map((entry) => [entry.id, entry.name]))

  const active = [crmSource, ...sources.values()].filter((source) =>
    ctx.isModuleEnabled(source.moduleId),
  )
  const progressRows = []
  const activityRows = []
  for (const source of active) {
    if (source.progress) progressRows.push(...(await source.progress(db, ctx, sinceAt)))
    if (source.lastActivity) activityRows.push(...(await source.lastActivity(db, ctx)))
  }

  const progress = [...mergeProgress(progressRows)]
    .filter(([teamId]) => names.has(teamId))
    .map(([teamId, items]) => ({ teamId, teamName: names.get(teamId)!, items }))
    .sort((a, b) => a.teamName.localeCompare(b.teamName) || a.teamId.localeCompare(b.teamId))

  const standstill = findStandstill(
    teams.map((entry) => ({ id: entry.id, name: entry.name, since: zonedDayKey(entry.createdAt) })),
    activityRows.map((row) => ({ teamId: row.teamId, day: zonedDayKey(row.at) })),
    today,
  )

  const requests = ctx.canAccess('crm.consultation.read')
    ? (await listConsultations(db, ctx, { pending: true }))
        .filter((request) => names.has(request.teamId))
        .map((request) => ({
          id: request.id,
          teamId: request.teamId,
          teamName: request.teamName,
          reason: request.reason,
          status: request.status as 'open' | 'scheduled',
          createdAt: request.createdAt,
          days: daysBetween(zonedDayKey(request.createdAt), today),
        }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    : []

  const appointments = ctx.canAccess('crm.appointment.read')
    ? await listAppointments(db, ctx, { from: today, to: until })
    : []
  const deadlines = await listCalendarEntries(db, ctx, { from: today, to: until })
  const upcoming: DigestDto['upcoming'] = [
    ...appointments.flatMap((entry) =>
      entry.teamId && names.has(entry.teamId)
        ? [
            {
              id: entry.id,
              teamId: entry.teamId,
              teamName: names.get(entry.teamId)!,
              kind: 'appointment' as const,
              title: entry.title,
              day: zonedDayKey(entry.startsAt),
              to: `/teams/${entry.teamId}?tab=appointments`,
            },
          ]
        : [],
    ),
    ...deadlines.flatMap((entry) =>
      entry.teamId && names.has(entry.teamId) && !entry.done
        ? [
            {
              id: entry.id,
              teamId: entry.teamId,
              teamName: names.get(entry.teamId)!,
              kind: 'deadline' as const,
              title: entry.title,
              day: entry.date,
              to: entry.to ?? `/teams/${entry.teamId}`,
            },
          ]
        : [],
    ),
  ].sort(
    (a, b) =>
      a.day.localeCompare(b.day) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
  )

  const [optOut] = await db
    .select({ id: crmDigestOptOut.id })
    .from(crmDigestOptOut)
    .where(eq(crmDigestOptOut.userId, ctx.user.id))

  return { since, today, progress, standstill, requests, upcoming, subscribed: !optOut }
}

/** Opt-out of the weekly e-mail; the page stays available. */
export async function setDigestSubscription(
  db: Tx,
  ctx: RequestContext,
  subscribed: boolean,
): Promise<{ subscribed: boolean }> {
  ctx.authorize('crm.digest.read')
  if (subscribed) {
    await db.delete(crmDigestOptOut).where(eq(crmDigestOptOut.userId, ctx.user.id))
  } else {
    await db
      .insert(crmDigestOptOut)
      .values({ organizationId: ctx.organization.id, userId: ctx.user.id })
      .onConflictDoNothing()
  }
  return { subscribed }
}
