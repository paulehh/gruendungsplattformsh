import { and, asc, eq, gte, lte, notInArray } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import { addDays } from '../../../core/shared/time'
import { CLOSED_STATUSES } from '../../shared/rights'
import type {
  deadlineCreateSchema,
  deadlineUpdateSchema,
  IpDeadlineDto,
  IpUpcomingDeadlineDto,
  UpcomingQuery,
} from '../../shared/schemas'
import { ipDeadline, ipDeadlineReminder, ipRight } from '../db/schema'
import { deadlineToDto, loadRight } from './rights'

async function loadDeadline(
  db: Tx,
  ctx: RequestContext,
  deadlineId: string,
  action: 'ip.right.read' | 'ip.right.manage',
) {
  const [row] = await db
    .select({ deadline: ipDeadline, teamId: ipRight.teamId })
    .from(ipDeadline)
    .innerJoin(ipRight, eq(ipRight.id, ipDeadline.rightId))
    .where(eq(ipDeadline.id, deadlineId))
  if (!row) throw notFound('ip_deadline_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row.deadline
}

export async function createDeadline(
  db: Tx,
  ctx: RequestContext,
  rightId: string,
  input: z.output<typeof deadlineCreateSchema>,
): Promise<IpDeadlineDto> {
  await loadRight(db, ctx, rightId, 'ip.right.manage')
  const [row] = await db
    .insert(ipDeadline)
    .values({
      organizationId: ctx.organization.id,
      rightId,
      title: input.title,
      dueDate: input.dueDate,
      note: input.note,
      reminderDays: input.reminderDays,
      createdBy: ctx.user.id,
    })
    .returning()
  return deadlineToDto(row!)
}

export async function updateDeadline(
  db: Tx,
  ctx: RequestContext,
  deadlineId: string,
  input: z.output<typeof deadlineUpdateSchema>,
): Promise<IpDeadlineDto> {
  const current = await loadDeadline(db, ctx, deadlineId, 'ip.right.manage')
  // A new due date starts the reminders over.
  if (input.dueDate && input.dueDate !== current.dueDate) {
    await db.delete(ipDeadlineReminder).where(eq(ipDeadlineReminder.deadlineId, deadlineId))
  }
  const doneChanged = input.done !== undefined && input.done !== current.done
  const [row] = await db
    .update(ipDeadline)
    .set({
      ...input,
      ...(doneChanged ? { doneAt: input.done ? new Date() : null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(ipDeadline.id, deadlineId))
    .returning()
  return deadlineToDto(row!)
}

export async function deleteDeadline(
  db: Tx,
  ctx: RequestContext,
  deadlineId: string,
): Promise<void> {
  await loadDeadline(db, ctx, deadlineId, 'ip.right.manage')
  await db.delete(ipDeadline).where(eq(ipDeadline.id, deadlineId))
}

const upcomingColumns = {
  id: ipDeadline.id,
  rightId: ipDeadline.rightId,
  rightTitle: ipRight.title,
  rightKind: ipRight.kind,
  teamId: ipRight.teamId,
  teamName: team.name,
  title: ipDeadline.title,
  dueDate: ipDeadline.dueDate,
  done: ipDeadline.done,
}

/**
 * Open deadlines up to `days` ahead, overdue ones included, of the rights the
 * actor may see. Deadlines of rejected, withdrawn or lapsed rights are left
 * out – they no longer need action.
 */
export async function listUpcomingDeadlines(
  db: Tx,
  ctx: RequestContext,
  query: UpcomingQuery,
  today: string,
): Promise<IpUpcomingDeadlineDto[]> {
  const scope = ctx.teamScope('ip.right.read')
  if (query.teamId) await requireTeamAccess(db, ctx, query.teamId, 'ip.right.read')
  return db
    .select(upcomingColumns)
    .from(ipDeadline)
    .innerJoin(ipRight, eq(ipRight.id, ipDeadline.rightId))
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(
      and(
        teamCondition(scope, ipRight.teamId),
        query.teamId ? eq(ipRight.teamId, query.teamId) : undefined,
        eq(ipDeadline.done, false),
        notInArray(ipRight.status, [...CLOSED_STATUSES]),
        lte(ipDeadline.dueDate, addDays(today, query.days)),
      ),
    )
    .orderBy(asc(ipDeadline.dueDate), asc(team.name), asc(ipDeadline.id))
    .limit(query.limit)
}

/** Deadlines in a range of calendar days (inclusive) for the calendar and its feed. */
export async function listDeadlinesInRange(
  db: Tx,
  ctx: RequestContext,
  range: { from: string; to: string; teamId?: string },
): Promise<IpUpcomingDeadlineDto[]> {
  const scope = ctx.teamScope('ip.right.read')
  return db
    .select(upcomingColumns)
    .from(ipDeadline)
    .innerJoin(ipRight, eq(ipRight.id, ipDeadline.rightId))
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(
      and(
        teamCondition(scope, ipRight.teamId),
        range.teamId ? eq(ipRight.teamId, range.teamId) : undefined,
        notInArray(ipRight.status, [...CLOSED_STATUSES]),
        gte(ipDeadline.dueDate, range.from),
        lte(ipDeadline.dueDate, range.to),
      ),
    )
    .orderBy(asc(ipDeadline.dueDate), asc(team.name), asc(ipDeadline.id))
    .limit(500)
}
