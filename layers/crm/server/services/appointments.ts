import { and, asc, eq, gte, lt } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import { invalid, notFound } from '../../../core/shared/errors'
import { addDays, fromZonedInput } from '../../shared/calendar'
import type {
  AppointmentDto,
  appointmentCreateSchema,
  appointmentUpdateSchema,
} from '../../shared/schemas'
import { crmAppointment } from '../db/schema'

type AppointmentRow = typeof crmAppointment.$inferSelect

function toDto(row: AppointmentRow, teamName: string | null): AppointmentDto {
  return {
    id: row.id,
    teamId: row.teamId,
    teamName,
    title: row.title,
    description: row.description,
    kind: row.kind,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    location: row.location,
    visibleToTeam: row.visibleToTeam,
  }
}

const isFounder = (ctx: RequestContext) => ctx.actor.role === 'founder'

export interface AppointmentFilter {
  /** First day (inclusive), `YYYY-MM-DD` in the platform time zone. */
  from?: string
  /** Last day (inclusive). */
  to?: string
  teamId?: string
  limit?: number
}

/**
 * Appointments in a range of calendar days (platform time zone, inclusive).
 * Founders only get the appointments released for their own team; internal
 * dates without a team never match their team filter.
 */
export async function listAppointments(
  db: Tx,
  ctx: RequestContext,
  query: AppointmentFilter = {},
): Promise<AppointmentDto[]> {
  const scope = ctx.teamScope('crm.appointment.read')
  if (query.teamId) await requireTeamAccess(db, ctx, query.teamId, 'crm.appointment.read')

  const rows = await db
    .select({ appointment: crmAppointment, teamName: team.name })
    .from(crmAppointment)
    .leftJoin(team, eq(team.id, crmAppointment.teamId))
    .where(
      and(
        teamCondition(scope, crmAppointment.teamId),
        isFounder(ctx) ? eq(crmAppointment.visibleToTeam, true) : undefined,
        query.teamId ? eq(crmAppointment.teamId, query.teamId) : undefined,
        query.from ? gte(crmAppointment.startsAt, fromZonedInput(query.from)) : undefined,
        query.to ? lt(crmAppointment.startsAt, fromZonedInput(addDays(query.to, 1))) : undefined,
      ),
    )
    .orderBy(asc(crmAppointment.startsAt), asc(crmAppointment.title))
    .limit(query.limit ?? 500)
  return rows.map((row) => toDto(row.appointment, row.teamName))
}

async function teamNameFor(db: Tx, teamId: string | null): Promise<string | null> {
  if (!teamId) return null
  // Loaded under RLS: another organization's team id is "not found".
  const [row] = await db.select({ name: team.name }).from(team).where(eq(team.id, teamId))
  if (!row) throw notFound('team_not_found')
  return row.name
}

export async function createAppointment(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof appointmentCreateSchema>,
): Promise<AppointmentDto> {
  ctx.authorize('crm.appointment.manage', { teamId: input.teamId })
  const teamName = await teamNameFor(db, input.teamId)
  const [row] = await db
    .insert(crmAppointment)
    .values({
      organizationId: ctx.organization.id,
      teamId: input.teamId,
      title: input.title,
      description: input.description,
      kind: input.kind,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      location: input.location,
      // Without a team there is nobody to show it to.
      visibleToTeam: input.teamId ? input.visibleToTeam : false,
      createdBy: ctx.user.id,
    })
    .returning()
  return toDto(row!, teamName)
}

async function loadAppointment(db: Tx, ctx: RequestContext, appointmentId: string) {
  const [row] = await db.select().from(crmAppointment).where(eq(crmAppointment.id, appointmentId))
  // Hidden appointments do not exist from a founder's point of view.
  if (!row || (isFounder(ctx) && !row.visibleToTeam)) throw notFound('appointment_not_found')
  return row
}

export async function updateAppointment(
  db: Tx,
  ctx: RequestContext,
  appointmentId: string,
  input: z.output<typeof appointmentUpdateSchema>,
): Promise<AppointmentDto> {
  const current = await loadAppointment(db, ctx, appointmentId)
  ctx.authorize('crm.appointment.manage', { teamId: current.teamId })

  const teamId = input.teamId === undefined ? current.teamId : input.teamId
  const teamName = await teamNameFor(db, teamId)
  const startsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt
  const endsAt =
    input.endsAt === undefined ? current.endsAt : input.endsAt ? new Date(input.endsAt) : null
  if (endsAt && endsAt <= startsAt) throw invalid('end_before_start')

  const [row] = await db
    .update(crmAppointment)
    .set({
      teamId,
      title: input.title,
      description: input.description,
      kind: input.kind,
      startsAt,
      endsAt,
      location: input.location,
      visibleToTeam: teamId ? (input.visibleToTeam ?? current.visibleToTeam) : false,
    })
    .where(eq(crmAppointment.id, appointmentId))
    .returning()
  return toDto(row!, teamName)
}

export async function deleteAppointment(
  db: Tx,
  ctx: RequestContext,
  appointmentId: string,
): Promise<void> {
  const current = await loadAppointment(db, ctx, appointmentId)
  ctx.authorize('crm.appointment.manage', { teamId: current.teamId })
  await db.delete(crmAppointment).where(eq(crmAppointment.id, appointmentId))
}
