import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { addDays, todayKey } from '../../../core/shared/time'
import { ForbiddenError } from '../../../core/shared/policy'
import { leadsActivity, leadsContact, leadsStage } from '../../server/db/schema'
import { addActivity, deleteActivity } from '../../server/services/activities'
import {
  createContact,
  deleteContact,
  getContact,
  listContacts,
  updateContact,
} from '../../server/services/contacts'
import {
  getBoard,
  getTeamOverview,
  listStages,
  moveContact,
  replaceStages,
} from '../../server/services/pipeline'
import {
  activityCreateSchema,
  contactCreateSchema,
  contactListQuerySchema,
  contactUpdateSchema,
  stagesUpdateSchema,
} from '../../shared/schemas'

/**
 * Mini-CRM of the founding teams against a real PostgreSQL with the runtime
 * role: only the own team edits its contacts, the advisory team reads them,
 * other teams and organizations see nothing.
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

const listQuery = (input: Record<string, unknown> = {}) => contactListQuerySchema.parse(input)

let advisor: RequestContext
let founder: RequestContext // Lena, SolarSense
let otherFounder: RequestContext // Sophie, MediTrack
let suedFounder: RequestContext
let solarsense: string
let meditrack: string
let hafenlogik: string
let engelId: string
/** Contacts and stages created here; removed again in afterAll. */
const createdContacts: string[] = []

async function contactByName(name: string) {
  const [row] = await owner.db.select().from(leadsContact).where(eq(leadsContact.name, name))
  return row!
}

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
  engelId = (await contactByName('Miriam Engel')).id
})

afterAll(async () => {
  if (createdContacts.length) {
    await owner.db.delete(leadsContact).where(inArray(leadsContact.id, createdContacts))
  }
  // MediTrack starts without a pipeline in the seed.
  await owner.db.delete(leadsStage).where(eq(leadsStage.teamId, meditrack))
  await app.close()
  await owner.close()
})

describe('row level security on leads tables', () => {
  it('shows nothing without an organization context', async () => {
    expect(await app.db.select().from(leadsContact)).toHaveLength(0)
    expect(await app.db.select().from(leadsStage)).toHaveLength(0)
    expect(await app.db.select().from(leadsActivity)).toHaveLength(0)
  })

  it('hides contacts of other organizations (404, not 403)', async () => {
    await expect(as(suedFounder, (tx) => getContact(tx, suedFounder, engelId))).rejects.toThrow(
      'leads_contact_not_found',
    )
    await expect(
      as(suedFounder, (tx) => listContacts(tx, suedFounder, solarsense, listQuery())),
    ).rejects.toThrow('team_not_found')
    await expect(
      as(founder, (tx) => listContacts(tx, founder, hafenlogik, listQuery())),
    ).rejects.toThrow('team_not_found')
    await expect(
      as(suedFounder, (tx) =>
        updateContact(tx, suedFounder, engelId, contactUpdateSchema.parse({ name: 'Fremd' })),
      ),
    ).rejects.toThrow('leads_contact_not_found')
  })
})

describe('reading', () => {
  it('lists the own team’s contacts with filters, search and a stable order', async () => {
    const all = await as(founder, (tx) => listContacts(tx, founder, solarsense, listQuery()))
    expect(all.total).toBe(6)
    expect(all.items.map((item) => item.name)).toEqual([
      'Dr. Aylin Kaya',
      'Holger Brandt',
      'Jan Lorenz',
      'Miriam Engel',
      'Petra Wolff',
      'Verbraucherzentrale Nordstadt',
    ])
    const engel = all.items.find((item) => item.name === 'Miriam Engel')!
    expect(engel.stageName).toBe('Im Gespräch')
    expect(engel.lastActivityOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    const investors = await as(founder, (tx) =>
      listContacts(tx, founder, solarsense, listQuery({ kind: 'investor' })),
    )
    expect(investors.items.map((item) => item.name)).toEqual(['Dr. Aylin Kaya'])
    const outside = await as(founder, (tx) =>
      listContacts(tx, founder, solarsense, listQuery({ stage: 'none' })),
    )
    expect(outside.items.map((item) => item.name)).toEqual(['Petra Wolff'])
    const search = await as(founder, (tx) =>
      listContacts(tx, founder, solarsense, listQuery({ q: 'stadtwerke' })),
    )
    expect(search.items.map((item) => item.name)).toEqual(['Miriam Engel'])
    // A wildcard in the search is taken literally.
    const literal = await as(founder, (tx) =>
      listContacts(tx, founder, solarsense, listQuery({ q: '%' })),
    )
    expect(literal.total).toBe(0)

    const byNextStep = await as(founder, (tx) =>
      listContacts(tx, founder, solarsense, listQuery({ sort: 'nextStep' })),
    )
    expect(byNextStep.items.slice(0, 3).map((item) => item.name)).toEqual([
      'Holger Brandt',
      'Miriam Engel',
      'Dr. Aylin Kaya',
    ])
  })

  it('lets the advisory team read, but not other teams', async () => {
    const page = await as(advisor, (tx) => listContacts(tx, advisor, solarsense, listQuery()))
    expect(page.total).toBe(6)
    const detail = await as(advisor, (tx) => getContact(tx, advisor, engelId))
    expect(detail.activities.map((activity) => activity.kind)).toEqual(['meeting', 'call'])
    expect(detail.activities[0]!.createdByName).toBe('Lena Hoffmann')
    expect(detail.teamName).toBe('SolarSense')

    await expect(as(otherFounder, (tx) => getContact(tx, otherFounder, engelId))).rejects.toThrow(
      ForbiddenError,
    )
    await expect(
      as(otherFounder, (tx) => listContacts(tx, otherFounder, solarsense, listQuery())),
    ).rejects.toThrow(ForbiddenError)
    await expect(as(otherFounder, (tx) => getBoard(tx, otherFounder, solarsense))).rejects.toThrow(
      ForbiddenError,
    )
  })

  it('shows the board and the overview with upcoming next steps', async () => {
    const board = await as(advisor, (tx) => getBoard(tx, advisor, solarsense))
    expect(board.stages.map((stage) => stage.name)).toEqual([
      'Recherche',
      'Erstkontakt',
      'Im Gespräch',
      'Angebot',
      'Gewonnen',
      'Kein Interesse',
    ])
    expect(board.unassigned.map((card) => card.name)).toEqual(['Petra Wolff'])
    expect(board.stages[2]!.items.map((card) => card.name)).toEqual(['Miriam Engel'])

    const today = todayKey()
    const overview = await as(advisor, (tx) => getTeamOverview(tx, advisor, solarsense, today))
    expect(overview.contactCount).toBe(6)
    expect(overview.byKind).toEqual({ customer: 3, partner: 2, investor: 1, other: 0 })
    // Overdue (Brandt) and within 14 days (Engel); Kaya is three weeks away.
    expect(overview.upcoming.map((contact) => contact.name)).toEqual([
      'Holger Brandt',
      'Miriam Engel',
    ])
    expect(overview.stages.find((stage) => stage.name === 'Gewonnen')!.contactCount).toBe(1)
    const later = await as(advisor, (tx) =>
      getTeamOverview(tx, advisor, solarsense, addDays(today, 10)),
    )
    expect(later.upcoming.map((contact) => contact.name)).toContain('Dr. Aylin Kaya')
  })
})

describe('writing', () => {
  it('lets only the own team create, edit and delete contacts', async () => {
    const input = contactCreateSchema.parse({
      name: 'Testkontakt Integration',
      company: 'Beispiel AG',
      email: ' test@beispiel.example ',
      kind: 'investor',
    })
    await expect(
      as(advisor, (tx) => createContact(tx, advisor, solarsense, input)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(otherFounder, (tx) => createContact(tx, otherFounder, solarsense, input)),
    ).rejects.toThrow(ForbiddenError)

    const created = await as(founder, (tx) => createContact(tx, founder, solarsense, input))
    createdContacts.push(created.id)
    expect(created).toMatchObject({
      name: 'Testkontakt Integration',
      email: 'test@beispiel.example',
      stageId: null,
      teamName: 'SolarSense',
    })

    await expect(
      as(advisor, (tx) =>
        updateContact(tx, advisor, created.id, contactUpdateSchema.parse({ name: 'X' })),
      ),
    ).rejects.toThrow(ForbiddenError)
    const updated = await as(founder, (tx) =>
      updateContact(
        tx,
        founder,
        created.id,
        contactUpdateSchema.parse({ nextStep: 'Anrufen', nextStepOn: '2099-01-15', phone: '' }),
      ),
    )
    expect(updated).toMatchObject({ nextStep: 'Anrufen', nextStepOn: '2099-01-15' })

    await expect(as(advisor, (tx) => deleteContact(tx, advisor, created.id))).rejects.toThrow(
      ForbiddenError,
    )
    await as(founder, (tx) => deleteContact(tx, founder, created.id))
    await expect(as(founder, (tx) => getContact(tx, founder, created.id))).rejects.toThrow(
      'leads_contact_not_found',
    )
  })

  it('accepts only stages of the same team', async () => {
    const [foreignStage] = await owner.db
      .select()
      .from(leadsStage)
      .where(eq(leadsStage.teamId, solarsense))
    // Sophie (MediTrack) uses a stage id of SolarSense.
    await expect(
      as(otherFounder, (tx) =>
        createContact(
          tx,
          otherFounder,
          meditrack,
          contactCreateSchema.parse({ name: 'Fremde Phase', stageId: foreignStage!.id }),
        ),
      ),
    ).rejects.toThrow('leads_stage_invalid')
    // Neither can a stage of another team be kept, renamed or moved into.
    await expect(
      as(otherFounder, (tx) =>
        replaceStages(
          tx,
          otherFounder,
          meditrack,
          stagesUpdateSchema.parse({ stages: [{ id: foreignStage!.id, name: 'Übernommen' }] }),
        ),
      ),
    ).rejects.toThrow('leads_stage_invalid')
  })

  it('moves contacts on the board and keeps the order', async () => {
    const stages = await as(founder, (tx) => listStages(tx, solarsense))
    const talking = stages.find((stage) => stage.name === 'Im Gespräch')!
    const brandt = await contactByName('Holger Brandt')
    const kaya = await contactByName('Dr. Aylin Kaya')
    const restore = [brandt, kaya]

    await expect(
      as(advisor, (tx) =>
        moveContact(tx, advisor, brandt.id, { stageId: talking.id, position: 0 }),
      ),
    ).rejects.toThrow(ForbiddenError)

    await as(founder, (tx) =>
      moveContact(tx, founder, brandt.id, { stageId: talking.id, position: 0 }),
    )
    const moved = await as(founder, (tx) =>
      moveContact(tx, founder, kaya.id, { stageId: talking.id, position: 1 }),
    )
    expect(moved.position).toBe(1)
    let board = await as(founder, (tx) => getBoard(tx, founder, solarsense))
    expect(board.stages.find((stage) => stage.id === talking.id)!.items.map((c) => c.name)).toEqual(
      ['Holger Brandt', 'Dr. Aylin Kaya', 'Miriam Engel'],
    )
    // A position beyond the end puts the card last.
    await as(founder, (tx) =>
      moveContact(tx, founder, brandt.id, { stageId: talking.id, position: 99 }),
    )
    board = await as(founder, (tx) => getBoard(tx, founder, solarsense))
    expect(board.stages.find((stage) => stage.id === talking.id)!.items.map((c) => c.name)).toEqual(
      ['Dr. Aylin Kaya', 'Miriam Engel', 'Holger Brandt'],
    )

    for (const row of restore) {
      await owner.db
        .update(leadsContact)
        .set({ stageId: row.stageId, position: row.position, updatedAt: row.updatedAt })
        .where(eq(leadsContact.id, row.id))
    }
    const engel = await contactByName('Miriam Engel')
    await owner.db.update(leadsContact).set({ position: 0 }).where(eq(leadsContact.id, engel.id))
  })

  it('sets up, reorders and trims a pipeline', async () => {
    const empty = await as(otherFounder, (tx) => getBoard(tx, otherFounder, meditrack))
    expect(empty).toEqual({ stages: [], unassigned: [] })
    await expect(
      as(advisor, (tx) =>
        replaceStages(tx, advisor, meditrack, stagesUpdateSchema.parse({ stages: [] })),
      ),
    ).rejects.toThrow(ForbiddenError)

    const created = await as(otherFounder, (tx) =>
      replaceStages(
        tx,
        otherFounder,
        meditrack,
        stagesUpdateSchema.parse({
          stages: [{ name: 'Erstkontakt' }, { name: 'Gespräch' }, { name: 'Pilot' }],
        }),
      ),
    )
    expect(created.map((stage) => [stage.name, stage.position])).toEqual([
      ['Erstkontakt', 0],
      ['Gespräch', 1],
      ['Pilot', 2],
    ])
    const [first, second, third] = created
    const contact = await as(otherFounder, (tx) =>
      createContact(
        tx,
        otherFounder,
        meditrack,
        contactCreateSchema.parse({ name: 'Pflegedienst Test', stageId: second!.id }),
      ),
    )
    createdContacts.push(contact.id)

    // Rename and reorder the first two, remove the stage with the contact.
    const result = await as(otherFounder, (tx) =>
      replaceStages(
        tx,
        otherFounder,
        meditrack,
        stagesUpdateSchema.parse({
          stages: [
            { id: third!.id, name: 'Pilotphase' },
            { id: first!.id, name: 'Erstkontakt' },
            { name: 'Abschluss' },
          ],
        }),
      ),
    )
    expect(result.map((stage) => stage.name)).toEqual(['Pilotphase', 'Erstkontakt', 'Abschluss'])
    const after = await as(otherFounder, (tx) => getContact(tx, otherFounder, contact.id))
    expect(after.stageId).toBeNull()
  })

  it('records activities of the own team only', async () => {
    const input = activityCreateSchema.parse({
      kind: 'call',
      body: 'Kurzes Telefonat zum Testen.',
      happenedOn: todayKey(),
    })
    await expect(as(advisor, (tx) => addActivity(tx, advisor, engelId, input))).rejects.toThrow(
      ForbiddenError,
    )
    await expect(
      as(otherFounder, (tx) => addActivity(tx, otherFounder, engelId, input)),
    ).rejects.toThrow(ForbiddenError)
    const activity = await as(founder, (tx) => addActivity(tx, founder, engelId, input))
    expect(activity.createdByName).toBe('Lena Hoffmann')
    const detail = await as(founder, (tx) => getContact(tx, founder, engelId))
    expect(detail.activities[0]!.id).toBe(activity.id)
    expect(detail.lastActivityOn).toBe(todayKey())

    await expect(as(advisor, (tx) => deleteActivity(tx, advisor, activity.id))).rejects.toThrow(
      ForbiddenError,
    )
    await expect(
      as(suedFounder, (tx) => deleteActivity(tx, suedFounder, activity.id)),
    ).rejects.toThrow('leads_activity_not_found')
    await as(founder, (tx) => deleteActivity(tx, founder, activity.id))
    const restored = await as(founder, (tx) => getContact(tx, founder, engelId))
    expect(restored.activities).toHaveLength(2)
  })
})
