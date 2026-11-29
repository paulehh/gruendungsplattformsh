// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import type { SeedRefs } from '../../../core/server/db/seed'
import { todayKey } from '../../../core/shared/time'
import type { LineSource } from '../../shared/plan'
import { DEFAULT_SCENARIOS } from '../../shared/plan'
import { financeLine, financePlan, financePriceModel } from './schema'

const monthly = (
  amountCents: number,
  from = 0,
  extra: Partial<Extract<LineSource, { type: 'recurring' }>> = {},
): LineSource => ({
  type: 'recurring',
  amountCents,
  from,
  to: null,
  interval: 1,
  growthBp: 0,
  growthPer: 'month',
  ...extra,
})
const units = (count: number, from: number, growthBp: number): LineSource => ({
  type: 'units',
  units: count,
  from,
  to: null,
  growthBp,
  growthPer: 'month',
})

/**
 * Demo finances: SolarSense has two price calculations and a three-year
 * plan that starts this month; MediTrack has nothing – the browser test
 * starts from there. Südhafen gets one calculation for the tenant tests.
 */
export async function seed(db: Database, refs: SeedRefs) {
  const n = refs.nordstadt
  const s = refs.suedhafen
  const solarsense = n.teams.solarsense!
  const base = { organizationId: n.id, teamId: solarsense }

  const [sensor, app] = await db
    .insert(financePriceModel)
    .values([
      {
        ...base,
        name: 'Sensor-Set für Balkonkraftwerke',
        unit: 'Set',
        costItems: [
          { label: 'Sensorplatine', amountCents: 1840 },
          { label: 'Gehäuse', amountCents: 410 },
          { label: 'Montage', amountCents: 650 },
          { label: 'Versand und Verpackung', amountCents: 490 },
        ],
        method: 'markup',
        rateBp: 7500,
        vatBp: 1900,
        fixedCostsCents: 950_000,
        assumptions: [
          'Vergleichbare Messgeräte kosten im Handel 70 bis 90 € brutto.',
          'Angebot der Platinenfertigung für 500 Stück vom Oktober.',
        ],
        createdBy: n.users.team,
      },
      {
        ...base,
        name: 'App-Abo Premium',
        unit: 'Abo pro Monat',
        costItems: [
          { label: 'Server und Datenhaltung', amountCents: 35 },
          { label: 'Zahlungsgebühr', amountCents: 25 },
        ],
        method: 'price',
        rateBp: 0,
        priceCents: 335,
        vatBp: 1900,
        assumptions: ['Brutto 3,99 € im Monat, wie bei vergleichbaren Energie-Apps.'],
        createdBy: n.users.team,
      },
    ])
    .returning({ id: financePriceModel.id })

  const [plan] = await db
    .insert(financePlan)
    .values({
      ...base,
      startMonth: todayKey().slice(0, 7),
      months: 36,
      openingBalanceCents: 1_500_000,
      scenarios: DEFAULT_SCENARIOS,
      updatedBy: n.users.team,
    })
    .returning({ id: financePlan.id })

  const lines: Array<{
    kind: 'revenue' | 'cost' | 'investment' | 'funding'
    label: string
    source: LineSource
    priceModelId?: string
    note?: string
  }> = [
    {
      kind: 'revenue',
      label: 'Verkauf Sensor-Sets',
      source: units(40, 3, 800),
      priceModelId: sensor!.id,
      note: 'Start nach der Pilotphase mit den Stadtwerken.',
    },
    {
      kind: 'revenue',
      label: 'App-Abo Premium',
      source: units(80, 6, 1000),
      priceModelId: app!.id,
    },
    {
      kind: 'cost',
      label: 'Material und Versand Sensor-Sets',
      source: units(40, 3, 800),
      priceModelId: sensor!.id,
    },
    {
      kind: 'cost',
      label: 'Personal',
      source: monthly(600_000, 0, { growthBp: 300, growthPer: 'year' }),
      note: 'Zwei Gründer:innen in Teilzeit, jährlich 3 % mehr.',
    },
    { kind: 'cost', label: 'Miete Werkstatt', source: monthly(90_000) },
    { kind: 'cost', label: 'Marketing', source: monthly(150_000, 3) },
    { kind: 'cost', label: 'Versicherungen', source: monthly(120_000, 0, { interval: 12 }) },
    {
      kind: 'investment',
      label: 'Lötstation und Messtechnik',
      source: { type: 'once', amountCents: 850_000, month: 0 },
    },
    {
      kind: 'investment',
      label: 'Werkzeug für die Gehäuse',
      source: { type: 'once', amountCents: 2_400_000, month: 2 },
    },
    {
      kind: 'funding',
      label: 'Gründungsstipendium (Sachmittel)',
      source: { type: 'once', amountCents: 3_000_000, month: 0 },
    },
    {
      kind: 'funding',
      label: 'Business Angel',
      source: { type: 'once', amountCents: 15_000_000, month: 9 },
      note: 'Gespräch mit Dr. Aylin Kaya läuft.',
    },
  ]
  const positions = new Map<string, number>()
  await db.insert(financeLine).values(
    lines.map((line) => {
      const position = positions.get(line.kind) ?? 0
      positions.set(line.kind, position + 1)
      return {
        ...base,
        planId: plan!.id,
        kind: line.kind,
        label: line.label,
        position,
        source: line.source,
        priceModelId: line.priceModelId ?? null,
        note: line.note ?? '',
      }
    }),
  )

  await db.insert(financePriceModel).values({
    organizationId: s.id,
    teamId: s.teams.hafenlogik!,
    name: 'Routenplanung je Hafenfahrt',
    unit: 'Fahrt',
    costItems: [{ label: 'Rechenzeit', amountCents: 120 }],
    method: 'margin',
    rateBp: 6000,
    vatBp: 1900,
    createdBy: s.users.team,
  })
}
