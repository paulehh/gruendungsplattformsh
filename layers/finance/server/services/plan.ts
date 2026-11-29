import { and, asc, count, desc, eq, gt, lt, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess } from '../../../core/server/services/teams'
import { conflict, invalid, notFound } from '../../../core/shared/errors'
import type { LineSource } from '../../shared/plan'
import { DEFAULT_SCENARIOS } from '../../shared/plan'
import type {
  FinanceLineDto,
  FinancePlanDto,
  FinanceTeamDto,
  lineCreateSchema,
  lineUpdateSchema,
  planUpdateSchema,
} from '../../shared/schemas'
import { FINANCE_MAX_LINES, lineIssues } from '../../shared/schemas'
import { financeLine, financePlan, financePriceModel } from '../db/schema'
import type { FinanceAction } from './prices'
import { listPriceModelRows } from './prices'

type PlanRow = typeof financePlan.$inferSelect
type LineRow = typeof financeLine.$inferSelect

function lineToDto(row: LineRow): FinanceLineDto {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    source: row.source,
    priceModelId: row.priceModelId,
    note: row.note,
    position: row.position,
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function planRow(db: Tx, teamId: string): Promise<PlanRow | undefined> {
  const [row] = await db.select().from(financePlan).where(eq(financePlan.teamId, teamId))
  return row
}

/** Lines of a plan: by kind (enum order), then position. */
export async function listLineRows(db: Tx, planId: string): Promise<LineRow[]> {
  return db
    .select()
    .from(financeLine)
    .where(eq(financeLine.planId, planId))
    .orderBy(asc(financeLine.kind), asc(financeLine.position), asc(financeLine.id))
}

async function planDto(db: Tx, row: PlanRow): Promise<FinancePlanDto> {
  const [editor] = row.updatedBy
    ? await db.select({ name: user.name }).from(user).where(eq(user.id, row.updatedBy))
    : []
  return {
    startMonth: row.startMonth,
    months: row.months,
    openingBalanceCents: row.openingBalanceCents,
    scenarios: row.scenarios,
    updatedAt: row.updatedAt.toISOString(),
    updatedByName: editor?.name ?? null,
  }
}

/** Everything the finance page of a team needs. */
export async function getTeamFinance(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<FinanceTeamDto> {
  const team = await requireTeamAccess(db, ctx, teamId, 'finance.plan.read')
  const plan = await planRow(db, teamId)
  return {
    team,
    plan: plan ? await planDto(db, plan) : null,
    lines: plan ? (await listLineRows(db, plan.id)).map(lineToDto) : [],
    priceModels: await listPriceModelRows(db, teamId),
  }
}

/** Creates the plan of a team or changes its settings and scenarios. */
export async function savePlan(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof planUpdateSchema>,
): Promise<FinancePlanDto> {
  await requireTeamAccess(db, ctx, teamId, 'finance.plan.manage')
  const existing = await planRow(db, teamId)
  const values = {
    startMonth: input.startMonth,
    months: input.months,
    openingBalanceCents: input.openingBalanceCents,
    scenarios: input.scenarios ?? existing?.scenarios ?? DEFAULT_SCENARIOS,
    updatedBy: ctx.user.id,
  }
  const [saved] = existing
    ? await db
        .update(financePlan)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(financePlan.id, existing.id))
        .returning()
    : await db
        .insert(financePlan)
        .values({ ...values, organizationId: ctx.organization.id, teamId })
        .returning()
  return planDto(db, saved!)
}

/** Loads a line under RLS and checks the action for its team (404/403). */
async function loadLine(
  db: Tx,
  ctx: RequestContext,
  lineId: string,
  action: FinanceAction,
): Promise<LineRow> {
  const [row] = await db.select().from(financeLine).where(eq(financeLine.id, lineId))
  if (!row) throw notFound('finance_line_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row
}

/** A price model from the input must belong to the same team (loaded under RLS). */
async function assertPriceModel(db: Tx, teamId: string, priceModelId: string): Promise<void> {
  const [row] = await db
    .select({ id: financePriceModel.id })
    .from(financePriceModel)
    .where(and(eq(financePriceModel.id, priceModelId), eq(financePriceModel.teamId, teamId)))
  if (!row) throw invalid('finance_price_model_invalid')
}

/** The first month of a line must lie inside the plan. */
function assertInsidePlan(source: LineSource, months: number) {
  const first = source.type === 'once' ? source.month : source.type === 'manual' ? 0 : source.from
  if (first >= months) throw invalid('finance_month_outside_plan')
}

function assertLine(line: Parameters<typeof lineIssues>[0]) {
  const issues = lineIssues(line)
  if (issues.length) throw invalid('finance_line_invalid', { issues })
}

export async function createLine(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof lineCreateSchema>,
): Promise<FinanceLineDto> {
  await requireTeamAccess(db, ctx, teamId, 'finance.plan.manage')
  const plan = await planRow(db, teamId)
  if (!plan) throw conflict('finance_plan_missing')
  assertLine(input)
  assertInsidePlan(input.source, plan.months)
  if (input.priceModelId) await assertPriceModel(db, teamId, input.priceModelId)

  const [totals] = await db
    .select({
      total: count(),
      last: sql<
        number | null
      >`max(${financeLine.position}) filter (where ${financeLine.kind} = ${input.kind})`,
    })
    .from(financeLine)
    .where(eq(financeLine.planId, plan.id))
  if ((totals?.total ?? 0) >= FINANCE_MAX_LINES) throw conflict('finance_line_limit')

  const [created] = await db
    .insert(financeLine)
    .values({
      ...input,
      organizationId: ctx.organization.id,
      teamId,
      planId: plan.id,
      position: totals?.last == null ? 0 : Number(totals.last) + 1,
    })
    .returning()
  return lineToDto(created!)
}

export async function updateLine(
  db: Tx,
  ctx: RequestContext,
  lineId: string,
  input: z.output<typeof lineUpdateSchema>,
): Promise<FinanceLineDto> {
  const row = await loadLine(db, ctx, lineId, 'finance.plan.manage')
  const merged = {
    kind: row.kind,
    source: input.source ?? row.source,
    priceModelId: input.priceModelId !== undefined ? input.priceModelId : row.priceModelId,
  }
  assertLine(merged)
  if (input.source) {
    const plan = await planRow(db, row.teamId)
    assertInsidePlan(input.source, plan!.months)
  }
  if (merged.priceModelId && merged.priceModelId !== row.priceModelId) {
    await assertPriceModel(db, row.teamId, merged.priceModelId)
  }
  const [saved] = await db
    .update(financeLine)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(financeLine.id, row.id))
    .returning()
  return lineToDto(saved!)
}

export async function deleteLine(db: Tx, ctx: RequestContext, lineId: string): Promise<void> {
  const row = await loadLine(db, ctx, lineId, 'finance.plan.manage')
  await db.delete(financeLine).where(eq(financeLine.id, row.id))
}

/** Swaps a line with its neighbour of the same kind. At the edge nothing changes. */
export async function moveLine(
  db: Tx,
  ctx: RequestContext,
  lineId: string,
  direction: 'up' | 'down',
): Promise<void> {
  const row = await loadLine(db, ctx, lineId, 'finance.plan.manage')
  const sameKind = and(eq(financeLine.planId, row.planId), eq(financeLine.kind, row.kind))
  const [neighbour] = await db
    .select()
    .from(financeLine)
    .where(
      and(
        sameKind,
        direction === 'up'
          ? lt(financeLine.position, row.position)
          : gt(financeLine.position, row.position),
      ),
    )
    .orderBy(direction === 'up' ? desc(financeLine.position) : asc(financeLine.position))
    .limit(1)
  if (!neighbour) return
  await db
    .update(financeLine)
    .set({ position: neighbour.position })
    .where(eq(financeLine.id, row.id))
  await db
    .update(financeLine)
    .set({ position: row.position })
    .where(eq(financeLine.id, neighbour.id))
}
