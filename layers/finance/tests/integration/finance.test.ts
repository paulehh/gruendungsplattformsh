import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { financeLine, financePlan, financePriceModel } from '../../server/db/schema'
import {
  createLine,
  deleteLine,
  getTeamFinance,
  moveLine,
  savePlan,
  updateLine,
} from '../../server/services/plan'
import { exportFile } from '../../server/services/export'
import { createPriceModel, deletePriceModel, updatePriceModel } from '../../server/services/prices'
import { projectPlan } from '../../shared/plan'
import { calculatePrice } from '../../shared/pricing'
import {
  exportQuerySchema,
  lineCreateSchema,
  lineUpdateSchema,
  planUpdateSchema,
  priceModelCreateSchema,
  priceModelUpdateSchema,
} from '../../shared/schemas'

/**
 * Price models and financial plan against a real PostgreSQL with the
 * runtime role: only the own team edits, the advisory team reads, other
 * teams and organizations see nothing.
 */
const app = connectAsApp()
const owner = connectAsOwner()

interface Fixture {
  orgId: string
  teamIds: Record<string, string>
  users: Record<string, { id: string; name: string; email: string }>
}
let nord: Fixture
let sued: Fixture

async function loadFixture(slug: string): Promise<Fixture> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const teams = await owner.db.select().from(team).where(eq(team.organizationId, org!.id))
  const members = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, org!.id))
  return {
    orgId: org!.id,
    teamIds: Object.fromEntries(teams.map((t) => [t.name, t.id])),
    users: Object.fromEntries(members.map((m) => [m.email.split('@')[0]!, m])),
  }
}

async function contextFor(fixture: Fixture, key: string): Promise<RequestContext> {
  const result = await buildContext(app.db, modules, fixture.users[key]!, fixture.orgId)
  if (result === 'no_membership') throw new Error(`no membership for ${key}`)
  return result
}

function as<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) {
  return withTenant(app.db, ctx.scope, fn)
}

let advisor: RequestContext
let founder: RequestContext // Lena, SolarSense
let otherFounder: RequestContext // Sophie, MediTrack
let suedFounder: RequestContext
let solarsense: string
let meditrack: string
let hafenlogik: string
let sensorId: string
let suedModelId: string
const createdModels: string[] = []

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  otherFounder = await contextFor(nord, 'team2')
  suedFounder = await contextFor(sued, 'team')
  solarsense = nord.teamIds.SolarSense!
  meditrack = nord.teamIds.MediTrack!
  hafenlogik = sued.teamIds.HafenLogik ?? Object.values(sued.teamIds)[0]!
  const [sensor] = await owner.db
    .select()
    .from(financePriceModel)
    .where(eq(financePriceModel.name, 'Sensor-Set für Balkonkraftwerke'))
  sensorId = sensor!.id
  const [suedModel] = await owner.db
    .select()
    .from(financePriceModel)
    .where(eq(financePriceModel.teamId, hafenlogik))
  suedModelId = suedModel!.id
  // MediTrack starts without a plan; a previous run may have left one.
  await owner.db.delete(financePlan).where(eq(financePlan.teamId, meditrack))
})

afterAll(async () => {
  await owner.db.delete(financePlan).where(eq(financePlan.teamId, meditrack))
  if (createdModels.length) {
    await owner.db.delete(financePriceModel).where(inArray(financePriceModel.id, createdModels))
  }
  await app.close()
  await owner.close()
})

describe('row level security on finance tables', () => {
  it('shows nothing without an organization context', async () => {
    expect(await app.db.select().from(financePriceModel)).toHaveLength(0)
    expect(await app.db.select().from(financePlan)).toHaveLength(0)
    expect(await app.db.select().from(financeLine)).toHaveLength(0)
  })

  it('hides other organizations (404, not 403)', async () => {
    await expect(
      as(suedFounder, (tx) => getTeamFinance(tx, suedFounder, solarsense)),
    ).rejects.toThrow('team_not_found')
    await expect(
      as(founder, (tx) =>
        updatePriceModel(tx, founder, suedModelId, priceModelUpdateSchema.parse({ name: 'Fremd' })),
      ),
    ).rejects.toThrow('finance_price_model_not_found')
    await expect(as(founder, (tx) => deletePriceModel(tx, founder, suedModelId))).rejects.toThrow(
      'finance_price_model_not_found',
    )
  })
})

describe('reading', () => {
  it('gives the own team its plan, lines and price models', async () => {
    const data = await as(founder, (tx) => getTeamFinance(tx, founder, solarsense))
    expect(data.team.name).toBe('SolarSense')
    expect(data.plan).toMatchObject({ months: 36, openingBalanceCents: 1_500_000 })
    expect(data.plan!.updatedByName).toBe('Lena Hoffmann')
    expect(data.priceModels.map((model) => model.name)).toEqual([
      'App-Abo Premium',
      'Sensor-Set für Balkonkraftwerke',
    ])
    const sensor = data.priceModels.find((model) => model.id === sensorId)!
    expect(sensor.usedBy).toBe(2)
    expect(calculatePrice(sensor).netPriceCents).toBe(5933)
    // Lines by kind (enum order), then position.
    expect(data.lines.map((line) => line.kind)).toEqual([
      'revenue',
      'revenue',
      'cost',
      'cost',
      'cost',
      'cost',
      'cost',
      'investment',
      'investment',
      'funding',
      'funding',
    ])
    // The projection of the stored plan works with what the API returns.
    const projection = projectPlan({
      settings: data.plan!,
      scenarios: data.plan!.scenarios,
      lines: data.lines,
      unitAmounts: new Map(
        data.priceModels.map((model) => {
          const calc = calculatePrice(model)
          return [model.id, { priceCents: calc.netPriceCents, unitCostCents: calc.unitCostCents }]
        }),
      ),
    })
    expect(projection.kpis.revenue).toBeGreaterThan(0)
    expect(projection.totals.funding[9]).toBe(15_000_000)
  })

  it('lets the advisory team read, but not other teams', async () => {
    const data = await as(advisor, (tx) => getTeamFinance(tx, advisor, solarsense))
    expect(data.lines).toHaveLength(11)
    await expect(
      as(otherFounder, (tx) => getTeamFinance(tx, otherFounder, solarsense)),
    ).rejects.toThrow(ForbiddenError)
  })

  it('returns an empty state for a team without plan', async () => {
    const data = await as(otherFounder, (tx) => getTeamFinance(tx, otherFounder, meditrack))
    expect(data).toMatchObject({ plan: null, lines: [], priceModels: [] })
  })
})

describe('price models (G1)', () => {
  it('lets only the own team create, change and delete', async () => {
    const input = priceModelCreateSchema.parse({
      name: 'Pflege-Dashboard',
      unit: 'Lizenz pro Monat',
      costItems: [{ label: 'Hosting', amountCents: 900 }],
      method: 'margin',
      rateBp: 7000,
      assumptions: ['Pflegedienste zahlen heute 49 € für Tourenplanung.'],
    })
    await expect(
      as(advisor, (tx) => createPriceModel(tx, advisor, meditrack, input)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(founder, (tx) => createPriceModel(tx, founder, meditrack, input)),
    ).rejects.toThrow(ForbiddenError)
    const created = await as(otherFounder, (tx) =>
      createPriceModel(tx, otherFounder, meditrack, input),
    )
    createdModels.push(created.id)
    expect(created).toMatchObject({ name: 'Pflege-Dashboard', usedBy: 0, vatBp: 1900 })
    expect(calculatePrice(created).netPriceCents).toBe(3000)

    await expect(
      as(advisor, (tx) =>
        updatePriceModel(tx, advisor, created.id, priceModelUpdateSchema.parse({ rateBp: 100 })),
      ),
    ).rejects.toThrow(ForbiddenError)
    const changed = await as(otherFounder, (tx) =>
      updatePriceModel(
        tx,
        otherFounder,
        created.id,
        priceModelUpdateSchema.parse({ method: 'price', priceCents: 4900 }),
      ),
    )
    expect(calculatePrice(changed).marginBp).toBe(8163)

    // Switching to a fixed price needs a price, also when only the method is sent.
    const [row] = await owner.db
      .update(financePriceModel)
      .set({ priceCents: null })
      .where(eq(financePriceModel.id, created.id))
      .returning()
    expect(row!.priceCents).toBeNull()
    await expect(
      as(otherFounder, (tx) =>
        updatePriceModel(tx, otherFounder, created.id, priceModelUpdateSchema.parse({ name: 'X' })),
      ),
    ).rejects.toThrow('finance_price_required')

    await as(otherFounder, (tx) => deletePriceModel(tx, otherFounder, created.id))
    createdModels.pop()
  })

  it('refuses to delete a price model in use (409)', async () => {
    await expect(as(founder, (tx) => deletePriceModel(tx, founder, sensorId))).rejects.toThrow(
      'finance_price_model_in_use',
    )
  })
})

describe('plan and lines (G2)', () => {
  it('creates the plan once per team, only for the own team', async () => {
    const settings = planUpdateSchema.parse({
      startMonth: '2027-01',
      months: 48,
      openingBalanceCents: 500_000,
    })
    await expect(as(advisor, (tx) => savePlan(tx, advisor, meditrack, settings))).rejects.toThrow(
      ForbiddenError,
    )
    const created = await as(otherFounder, (tx) => savePlan(tx, otherFounder, meditrack, settings))
    expect(created.scenarios.cautious.revenueBp).toBe(8000)
    const changed = await as(otherFounder, (tx) =>
      savePlan(
        tx,
        otherFounder,
        meditrack,
        planUpdateSchema.parse({
          ...settings,
          months: 60,
          scenarios: {
            cautious: { revenueBp: 7000, costBp: 12_000, delayMonths: 6 },
            optimistic: { revenueBp: 13_000, costBp: 9500, delayMonths: 0 },
          },
        }),
      ),
    )
    expect(changed).toMatchObject({ months: 60, updatedByName: 'Sophie Brandt' })
    expect(changed.scenarios.cautious.delayMonths).toBe(6)
    const rows = await owner.db.select().from(financePlan).where(eq(financePlan.teamId, meditrack))
    expect(rows).toHaveLength(1)
  })

  it('adds, changes, orders and deletes lines', async () => {
    const rent = lineCreateSchema.parse({
      kind: 'cost',
      label: 'Miete',
      source: { type: 'recurring', amountCents: 80_000, from: 0 },
    })
    await expect(as(founder, (tx) => createLine(tx, founder, meditrack, rent))).rejects.toThrow(
      ForbiddenError,
    )
    const first = await as(otherFounder, (tx) => createLine(tx, otherFounder, meditrack, rent))
    const second = await as(otherFounder, (tx) =>
      createLine(tx, otherFounder, meditrack, { ...rent, label: 'Software' }),
    )
    const revenue = await as(otherFounder, (tx) =>
      createLine(
        tx,
        otherFounder,
        meditrack,
        lineCreateSchema.parse({
          kind: 'revenue',
          label: 'Beratung',
          source: { type: 'once', amountCents: 300_000, month: 5 },
        }),
      ),
    )
    expect([first.position, second.position, revenue.position]).toEqual([0, 1, 0])

    await as(otherFounder, (tx) => moveLine(tx, otherFounder, second.id, 'up'))
    // At the top nothing changes.
    await as(otherFounder, (tx) => moveLine(tx, otherFounder, second.id, 'up'))
    let data = await as(otherFounder, (tx) => getTeamFinance(tx, otherFounder, meditrack))
    expect(data.lines.map((line) => line.label)).toEqual(['Beratung', 'Software', 'Miete'])

    const updated = await as(otherFounder, (tx) =>
      updateLine(
        tx,
        otherFounder,
        first.id,
        lineUpdateSchema.parse({
          label: 'Büromiete',
          source: { type: 'recurring', amountCents: 90_000, from: 2, interval: 3 },
        }),
      ),
    )
    expect(updated.source).toMatchObject({ amountCents: 90_000, interval: 3 })
    await expect(
      as(advisor, (tx) =>
        updateLine(tx, advisor, first.id, lineUpdateSchema.parse({ label: 'X' })),
      ),
    ).rejects.toThrow(ForbiddenError)

    await as(otherFounder, (tx) => deleteLine(tx, otherFounder, second.id))
    data = await as(otherFounder, (tx) => getTeamFinance(tx, otherFounder, meditrack))
    expect(data.lines.map((line) => line.label)).toEqual(['Beratung', 'Büromiete'])
  })

  it('checks price models, kinds and months of a line', async () => {
    const units = {
      kind: 'revenue',
      label: 'Lizenzen',
      source: { type: 'units', units: 10, from: 0 },
    } as const
    // A price model of another team (same organization) is rejected.
    await expect(
      as(otherFounder, (tx) =>
        createLine(
          tx,
          otherFounder,
          meditrack,
          lineCreateSchema.parse({ ...units, priceModelId: sensorId }),
        ),
      ),
    ).rejects.toThrow('finance_price_model_invalid')
    // One of another organization is not even visible.
    await expect(
      as(otherFounder, (tx) =>
        createLine(
          tx,
          otherFounder,
          meditrack,
          lineCreateSchema.parse({ ...units, priceModelId: suedModelId }),
        ),
      ),
    ).rejects.toThrow('finance_price_model_invalid')
    // Months beyond the horizon of the plan (SolarSense plans 36 months).
    await expect(
      as(founder, (tx) =>
        createLine(
          tx,
          founder,
          solarsense,
          lineCreateSchema.parse({
            kind: 'cost',
            label: 'Später',
            source: { type: 'once', amountCents: 100, month: 40 },
          }),
        ),
      ),
    ).rejects.toThrow('finance_month_outside_plan')

    // Updates are checked against the stored kind: no quantity source for a revenue line without model.
    const [line] = await owner.db
      .select()
      .from(financeLine)
      .where(eq(financeLine.label, 'Miete Werkstatt'))
    await expect(
      as(founder, (tx) =>
        updateLine(
          tx,
          founder,
          line!.id,
          lineUpdateSchema.parse({ source: { type: 'units', units: 1, from: 0 } }),
        ),
      ),
    ).rejects.toThrow('finance_line_invalid')
    await expect(
      as(founder, (tx) =>
        updateLine(
          tx,
          founder,
          line!.id,
          lineUpdateSchema.parse({ source: { type: 'once', amountCents: -100, month: 0 } }),
        ),
      ),
    ).rejects.toThrow('finance_line_invalid')
  })

  it('needs a plan before lines can be added', async () => {
    await owner.db.delete(financePlan).where(eq(financePlan.teamId, meditrack))
    await expect(
      as(otherFounder, (tx) =>
        createLine(
          tx,
          otherFounder,
          meditrack,
          lineCreateSchema.parse({
            kind: 'cost',
            label: 'Miete',
            source: { type: 'once', amountCents: 100, month: 0 },
          }),
        ),
      ),
    ).rejects.toThrow('finance_plan_missing')
  })
})

describe('export (G4)', () => {
  it('exports the stored plan for the advisory team as XLSX and CSV', async () => {
    const data = await as(advisor, (tx) => getTeamFinance(tx, advisor, solarsense))
    const workbook = exportFile(data, exportQuerySchema.parse({}), '2027-03-15')
    expect(workbook.fileName).toBe('finanzplanung-solarsense-2027-03-15.xlsx')
    expect(workbook.body.subarray(0, 4).toString('hex')).toBe('504b0304')
    const csv = exportFile(
      data,
      exportQuerySchema.parse({ format: 'csv', scenario: 'optimistic' }),
      '2027-03-15',
    )
    expect(csv.fileName).toBe('finanzplanung-solarsense-optimistisch-2027-03-15.csv')
    const rows = csv.body.toString('utf8').split('\r\n')
    // Header, 11 lines, a sum per kind, result, cash flow, balance and the final line break.
    expect(rows).toHaveLength(1 + 11 + 4 + 3 + 1)
    expect(rows[1]).toMatch(/^Verkauf Sensor-Sets;Umsatz;/)
  })

  it('has nothing to export without a plan (409)', async () => {
    await owner.db.delete(financePlan).where(eq(financePlan.teamId, meditrack))
    const data = await as(otherFounder, (tx) => getTeamFinance(tx, otherFounder, meditrack))
    expect(() => exportFile(data, exportQuerySchema.parse({}), '2027-03-15')).toThrow(
      'finance_plan_missing_export',
    )
  })

  it('rejects unknown formats and scenarios', () => {
    expect(exportQuerySchema.safeParse({ format: 'pdf' }).success).toBe(false)
    expect(exportQuerySchema.safeParse({ scenario: 'worst' }).success).toBe(false)
  })
})
