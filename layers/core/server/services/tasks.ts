import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { notFound } from '../../shared/errors'
import { ForbiddenError } from '../../shared/policy'
import type { TaskDto, taskCreateSchema, taskUpdateSchema } from '../../shared/schemas'
import type { Tx } from '../db/client'
import { task, team } from '../db/schema'
import type { RequestContext } from './context'
import { teamCondition } from './teams'

type TaskRow = typeof task.$inferSelect

function toDto(row: TaskRow, teamName: string | null): TaskDto {
  return {
    id: row.id,
    teamId: row.teamId,
    teamName,
    title: row.title,
    description: row.description,
    kind: row.kind,
    audience: row.audience,
    status: row.status,
    dueDate: row.dueDate,
    sourceType: row.sourceType,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  }
}

/** Founders only ever see tasks that are addressed to their team. */
function isFounder(ctx: RequestContext) {
  return ctx.actor.role === 'founder'
}

export async function listTasks(
  db: Tx,
  ctx: RequestContext,
  filter: { teamId?: string; status?: TaskRow['status']; open?: boolean } = {},
): Promise<TaskDto[]> {
  const scope = ctx.teamScope('core.task.read')
  if (filter.teamId) ctx.authorize('core.task.read', { teamId: filter.teamId })

  const rows = await db
    .select({ task, teamName: team.name })
    .from(task)
    .leftJoin(team, eq(team.id, task.teamId))
    .where(
      and(
        teamCondition(scope, task.teamId),
        isFounder(ctx) ? eq(task.audience, 'team') : undefined,
        filter.teamId ? eq(task.teamId, filter.teamId) : undefined,
        filter.status ? eq(task.status, filter.status) : undefined,
        filter.open ? inArray(task.status, ['open', 'in_progress']) : undefined,
      ),
    )
    .orderBy(
      sql`case when ${task.status} in ('open', 'in_progress') then 0 else 1 end`,
      sql`${task.dueDate} asc nulls last`,
      desc(task.createdAt),
    )
    .limit(300)
  return rows.map((row) => toDto(row.task, row.teamName))
}

export interface CreateTaskInput extends z.output<typeof taskCreateSchema> {
  sourceType?: string
  sourceId?: string
}

export async function createTask(
  db: Tx,
  ctx: RequestContext,
  input: CreateTaskInput,
): Promise<TaskDto> {
  let teamName: string | null = null
  if (input.teamId) {
    // Load under RLS first: a foreign organization's team id is "not found".
    const [found] = await db.select({ name: team.name }).from(team).where(eq(team.id, input.teamId))
    if (!found) throw notFound('team_not_found')
    teamName = found.name
    ctx.authorize('core.task.create', { teamId: input.teamId })
  } else if (isFounder(ctx) || !ctx.canAccess('core.task.create')) {
    throw new ForbiddenError('core.task.create')
  }

  const founder = isFounder(ctx)
  const [row] = await db
    .insert(task)
    .values({
      organizationId: ctx.organization.id,
      teamId: input.teamId,
      title: input.title,
      description: input.description,
      // Founders can only create plain tasks for their own team.
      kind: founder ? 'task' : input.kind,
      audience: founder ? 'team' : input.teamId ? input.audience : 'advisors',
      dueDate: input.dueDate,
      sourceType: founder ? 'manual' : (input.sourceType ?? 'manual'),
      sourceId: founder ? undefined : input.sourceId,
      createdBy: ctx.user.id,
    })
    .returning()
  return toDto(row!, teamName)
}

async function loadTask(db: Tx, ctx: RequestContext, taskId: string) {
  const [row] = await db
    .select({ task, teamName: team.name })
    .from(task)
    .leftJoin(team, eq(team.id, task.teamId))
    .where(eq(task.id, taskId))
  // Internal tasks do not exist from a founder's point of view.
  if (!row || (isFounder(ctx) && row.task.audience !== 'team')) throw notFound('task_not_found')
  return row
}

export async function updateTask(
  db: Tx,
  ctx: RequestContext,
  taskId: string,
  input: z.output<typeof taskUpdateSchema>,
): Promise<TaskDto> {
  const current = await loadTask(db, ctx, taskId)
  ctx.authorize('core.task.update', { teamId: current.task.teamId })

  // Founders report progress; content and deadlines are set by the advisory
  // team (or by the founder for tasks they created themselves).
  const ownTask = current.task.createdBy === ctx.user.id
  const patch = isFounder(ctx) && !ownTask ? { status: input.status } : input
  const completedAt =
    patch.status === undefined
      ? undefined
      : patch.status === 'done'
        ? (current.task.completedAt ?? new Date())
        : null

  const [row] = await db
    .update(task)
    .set({ ...patch, completedAt })
    .where(eq(task.id, taskId))
    .returning()
  return toDto(row!, current.teamName)
}

export async function deleteTask(db: Tx, ctx: RequestContext, taskId: string): Promise<void> {
  const current = await loadTask(db, ctx, taskId)
  ctx.authorize('core.task.delete', { teamId: current.task.teamId })
  await db.delete(task).where(eq(task.id, taskId))
}
