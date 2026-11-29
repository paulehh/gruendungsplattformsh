import { and, asc, count, eq, isNotNull, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess } from '../../../core/server/services/teams'
import { BP_FULL } from '../../shared/money'
import type {
  FinancePriceModelDto,
  priceModelCreateSchema,
  priceModelUpdateSchema,
} from '../../shared/schemas'
import { FINANCE_MAX_PRICE_MODELS } from '../../shared/schemas'
import { conflict, invalid, notFound } from '../../../core/shared/errors'
import { financeLine, financePriceModel } from '../db/schema'

export type FinanceAction = 'finance.plan.read' | 'finance.plan.manage'
type PriceModelRow = typeof financePriceModel.$inferSelect

/**
 * Loads a price model under row level security and checks the action for
 * its team: another organization → 404, another team → 403.
 */
export async function loadPriceModel(
  db: Tx,
  ctx: RequestContext,
  priceModelId: string,
  action: FinanceAction,
): Promise<PriceModelRow> {
  const [row] = await db
    .select()
    .from(financePriceModel)
    .where(eq(financePriceModel.id, priceModelId))
  if (!row) throw notFound('finance_price_model_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row
}

/** Number of lines per price model of a team (one grouped query, no N+1). */
async function usage(db: Tx, teamId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ priceModelId: financeLine.priceModelId, total: count() })
    .from(financeLine)
    .where(and(eq(financeLine.teamId, teamId), isNotNull(financeLine.priceModelId)))
    .groupBy(financeLine.priceModelId)
  return new Map(rows.map((row) => [row.priceModelId!, row.total]))
}

function toDto(row: PriceModelRow, used: number): FinancePriceModelDto {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    costItems: row.costItems,
    method: row.method,
    rateBp: row.rateBp,
    priceCents: row.priceCents,
    vatBp: row.vatBp,
    fixedCostsCents: row.fixedCostsCents,
    assumptions: row.assumptions,
    usedBy: used,
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Price models of a team, by name; access is checked by the caller. */
export async function listPriceModelRows(db: Tx, teamId: string): Promise<FinancePriceModelDto[]> {
  const rows = await db
    .select()
    .from(financePriceModel)
    .where(eq(financePriceModel.teamId, teamId))
    .orderBy(asc(sql`lower(${financePriceModel.name})`), asc(financePriceModel.id))
  const used = await usage(db, teamId)
  return rows.map((row) => toDto(row, used.get(row.id) ?? 0))
}

async function getPriceModelDto(db: Tx, id: string): Promise<FinancePriceModelDto> {
  const [row] = await db.select().from(financePriceModel).where(eq(financePriceModel.id, id))
  const used = await usage(db, row!.teamId)
  return toDto(row!, used.get(row!.id) ?? 0)
}

/** The combination of method, rate and price must give a finite price. */
function assertPricing(model: Pick<PriceModelRow, 'method' | 'rateBp' | 'priceCents'>) {
  if (model.method === 'margin' && model.rateBp >= BP_FULL) {
    throw invalid('finance_margin_too_high')
  }
  if (model.method === 'price' && model.priceCents === null) {
    throw invalid('finance_price_required')
  }
}

export async function createPriceModel(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof priceModelCreateSchema>,
): Promise<FinancePriceModelDto> {
  await requireTeamAccess(db, ctx, teamId, 'finance.plan.manage')
  assertPricing(input)
  const [existing] = await db
    .select({ total: count() })
    .from(financePriceModel)
    .where(eq(financePriceModel.teamId, teamId))
  if ((existing?.total ?? 0) >= FINANCE_MAX_PRICE_MODELS) {
    throw conflict('finance_price_model_limit')
  }
  const [created] = await db
    .insert(financePriceModel)
    .values({ ...input, organizationId: ctx.organization.id, teamId, createdBy: ctx.user.id })
    .returning({ id: financePriceModel.id })
  return getPriceModelDto(db, created!.id)
}

export async function updatePriceModel(
  db: Tx,
  ctx: RequestContext,
  priceModelId: string,
  input: z.output<typeof priceModelUpdateSchema>,
): Promise<FinancePriceModelDto> {
  const row = await loadPriceModel(db, ctx, priceModelId, 'finance.plan.manage')
  assertPricing({ ...row, ...input })
  await db
    .update(financePriceModel)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(financePriceModel.id, row.id))
  return getPriceModelDto(db, row.id)
}

/** A price model that a line of the plan uses cannot be deleted (409). */
export async function deletePriceModel(
  db: Tx,
  ctx: RequestContext,
  priceModelId: string,
): Promise<void> {
  const row = await loadPriceModel(db, ctx, priceModelId, 'finance.plan.manage')
  const [used] = await db
    .select({ total: count() })
    .from(financeLine)
    .where(and(eq(financeLine.priceModelId, row.id), eq(financeLine.teamId, row.teamId)))
  if ((used?.total ?? 0) > 0) throw conflict('finance_price_model_in_use')
  await db.delete(financePriceModel).where(eq(financePriceModel.id, row.id))
}
