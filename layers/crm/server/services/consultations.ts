import type { SQL } from 'drizzle-orm'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { task, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import type { TaskStatus } from '../../../core/shared/schemas'
import type { ConsultationDto, ConsultationStatus } from '../../shared/schemas'
import { crmConsultationRequest } from '../db/schema'

/**
 * Consultation requests: a team asks for a personal conversation – directly
 * or through the AI assistant when it reaches its limits. Every request is
 * paired with a task for the advisory team.
 */

export interface CreateConsultationRequestInput {
  teamId: string
  source: 'assistant' | 'manual'
  reason: string
  summary: string
}

/** Days the advisory team has to react before the paired task is due. */
const RESPONSE_DAYS = 3

function dueDate(): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + RESPONSE_DAYS)
  return date.toISOString().slice(0, 10)
}

export async function createConsultationRequest(
  db: Tx,
  ctx: RequestContext,
  input: CreateConsultationRequestInput,
): Promise<{ id: string; taskId: string }> {
  // Load under RLS first: a foreign organization's team id is "not found".
  const [found] = await db
    .select({ id: team.id, name: team.name })
    .from(team)
    .where(eq(team.id, input.teamId))
  if (!found) throw notFound('team_not_found')
  ctx.authorize('crm.consultation.create', { teamId: input.teamId })

  const [request] = await db
    .insert(crmConsultationRequest)
    .values({
      organizationId: ctx.organization.id,
      teamId: input.teamId,
      requestedBy: ctx.user.id,
      source: input.source,
      reason: input.reason,
      summary: input.summary,
    })
    .returning({ id: crmConsultationRequest.id })

  // Inserted directly instead of through `createTask`: the task is internal
  // to the advisory team even when a founder (or the assistant acting for a
  // founder) triggers the request.
  const [created] = await db
    .insert(task)
    .values({
      organizationId: ctx.organization.id,
      teamId: input.teamId,
      title: `Gesprächsanfrage: ${found.name}`,
      description: input.summary,
      kind: 'consultation',
      audience: 'advisors',
      dueDate: dueDate(),
      sourceType: input.source === 'assistant' ? 'assistant_escalation' : 'manual',
      sourceId: request!.id,
      createdBy: ctx.user.id,
    })
    .returning({ id: task.id })

  await db
    .update(crmConsultationRequest)
    .set({ taskId: created!.id })
    .where(eq(crmConsultationRequest.id, request!.id))

  return { id: request!.id, taskId: created!.id }
}

async function selectConsultations(db: Tx, where: SQL | undefined): Promise<ConsultationDto[]> {
  const rows = await db
    .select({
      id: crmConsultationRequest.id,
      teamId: crmConsultationRequest.teamId,
      teamName: team.name,
      requestedByName: user.name,
      source: crmConsultationRequest.source,
      reason: crmConsultationRequest.reason,
      summary: crmConsultationRequest.summary,
      status: crmConsultationRequest.status,
      taskId: crmConsultationRequest.taskId,
      createdAt: crmConsultationRequest.createdAt,
      resolvedAt: crmConsultationRequest.resolvedAt,
    })
    .from(crmConsultationRequest)
    .innerJoin(team, eq(team.id, crmConsultationRequest.teamId))
    .leftJoin(user, eq(user.id, crmConsultationRequest.requestedBy))
    .where(where)
    .orderBy(
      sql`case when ${crmConsultationRequest.status} in ('open', 'scheduled') then 0 else 1 end`,
      desc(crmConsultationRequest.createdAt),
    )
    .limit(300)
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
  }))
}

export async function listConsultations(
  db: Tx,
  ctx: RequestContext,
  filter: { status?: ConsultationStatus; pending?: boolean; teamId?: string } = {},
): Promise<ConsultationDto[]> {
  const scope = ctx.teamScope('crm.consultation.read')
  if (filter.teamId) await requireTeamAccess(db, ctx, filter.teamId, 'crm.consultation.read')

  return selectConsultations(
    db,
    and(
      teamCondition(scope, crmConsultationRequest.teamId),
      filter.teamId ? eq(crmConsultationRequest.teamId, filter.teamId) : undefined,
      filter.status ? eq(crmConsultationRequest.status, filter.status) : undefined,
      filter.pending ? inArray(crmConsultationRequest.status, ['open', 'scheduled']) : undefined,
    ),
  )
}

/** The paired task follows the request. */
const TASK_STATUS: Record<ConsultationStatus, TaskStatus> = {
  open: 'open',
  scheduled: 'in_progress',
  done: 'done',
  dismissed: 'cancelled',
}

export async function updateConsultationStatus(
  db: Tx,
  ctx: RequestContext,
  requestId: string,
  status: ConsultationStatus,
): Promise<ConsultationDto> {
  const [current] = await db
    .select({
      id: crmConsultationRequest.id,
      teamId: crmConsultationRequest.teamId,
      taskId: crmConsultationRequest.taskId,
      resolvedAt: crmConsultationRequest.resolvedAt,
    })
    .from(crmConsultationRequest)
    .where(eq(crmConsultationRequest.id, requestId))
  if (!current) throw notFound('consultation_not_found')
  ctx.authorize('crm.consultation.manage', { teamId: current.teamId })

  const resolved = status === 'done' || status === 'dismissed'
  await db
    .update(crmConsultationRequest)
    .set({ status, resolvedAt: resolved ? (current.resolvedAt ?? new Date()) : null })
    .where(eq(crmConsultationRequest.id, requestId))
  if (current.taskId) {
    await db
      .update(task)
      .set({ status: TASK_STATUS[status], completedAt: status === 'done' ? new Date() : null })
      .where(eq(task.id, current.taskId))
  }

  const [updated] = await selectConsultations(db, eq(crmConsultationRequest.id, requestId))
  return updated!
}
