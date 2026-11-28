import { randomUUID } from 'node:crypto'
// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import type { SeedRefs } from '../../../core/server/db/seed'
import { timeFromNow } from '../../../core/server/db/seed'
import type { CanvasContent } from '../../shared/content'
import { countNotes } from '../../shared/content'
import { applyOperations, createDoc, encodeDoc, readContent } from '../../shared/doc'
import type { FieldKey } from '../../shared/fields'
import { canvasBoard, canvasComment, canvasVersion } from './schema'

/** SolarSense: the first draft (saved as a version) and today's state. */
const DRAFT: Partial<Record<FieldKey, string[]>> = {
  key_partners: ['Hersteller von Balkonkraftwerken'],
  key_activities: ['App- und Prognoseentwicklung'],
  value_propositions: ['Ertrag messen und mit Wetterdaten vergleichen'],
  channels: ['Online-Shop'],
  customer_segments: ['Mieter:innen mit Balkonkraftwerk'],
  revenue_streams: ['Verkauf des Sensors'],
}

const ADDITIONS: Partial<Record<FieldKey, string[]>> = {
  key_partners: ['Wetterdienst (Prognosedaten)', 'Elektrofachhandel'],
  key_activities: ['Sensorfertigung in Kleinserie'],
  key_resources: ['Prognosemodell', 'Sensor-Hardware (Prototyp)'],
  value_propositions: ['Konkrete Tipps zur Ausrichtung der Module', 'Defekte früh erkennen'],
  customer_relationships: ['Self-Service in der App', 'Community-Forum'],
  channels: ['Baumärkte'],
  customer_segments: ['Eigenheimbesitzer:innen mit kleinen Anlagen'],
  cost_structure: ['Hardware und Fertigung', 'Server und Lizenz für Wetterdaten'],
  revenue_streams: ['Optionales Abo für Prognosen'],
}

function addAll(doc: ReturnType<typeof createDoc>, notes: Partial<Record<FieldKey, string[]>>) {
  applyOperations(
    doc,
    Object.entries(notes).flatMap(([field, texts]) =>
      texts.map((text) => ({
        type: 'add' as const,
        id: randomUUID(),
        field: field as FieldKey,
        text,
      })),
    ),
  )
}

export async function seed(db: Database, refs: SeedRefs): Promise<void> {
  const n = refs.nordstadt
  const doc = createDoc()
  addAll(doc, DRAFT)
  const draft: CanvasContent = readContent(doc)
  addAll(doc, ADDITIONS)
  const content = readContent(doc)

  const [board] = await db
    .insert(canvasBoard)
    .values({
      organizationId: n.id,
      teamId: n.teams.solarsense!,
      state: encodeDoc(doc),
      content,
      noteCount: countNotes(content),
      revision: 12,
      createdAt: timeFromNow(-21, 10),
      updatedAt: timeFromNow(-2, 16, 40),
      updatedBy: n.users.team,
    })
    .returning({ id: canvasBoard.id })

  await db.insert(canvasVersion).values({
    organizationId: n.id,
    boardId: board!.id,
    name: 'Erster Entwurf nach dem Kick-off',
    snapshot: draft,
    noteCount: countNotes(draft),
    createdBy: n.users.team,
    createdAt: timeFromNow(-20, 15),
  })

  await db.insert(canvasComment).values([
    {
      organizationId: n.id,
      boardId: board!.id,
      field: 'revenue_streams',
      body: 'Wie viel würden Kund:innen für das Abo zahlen? Bitte in den nächsten Interviews konkret nachfragen.',
      authorId: n.users.advisor,
      createdAt: timeFromNow(-1, 9, 15),
    },
    {
      organizationId: n.id,
      boardId: board!.id,
      field: 'customer_segments',
      body: 'Eigenheimbesitzer:innen sind ein zweites Segment mit anderen Bedürfnissen – lohnt sich eine eigene Notiz?',
      authorId: n.users.advisor,
      createdAt: timeFromNow(-12, 11),
      resolvedAt: timeFromNow(-2, 16, 30),
      resolvedBy: n.users.team,
    },
  ])
}
