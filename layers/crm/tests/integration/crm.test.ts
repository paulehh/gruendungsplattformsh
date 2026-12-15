import { asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import {
  membership,
  organization,
  task,
  team,
  teamPhase,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { listTasks } from '../../../core/server/services/tasks'
import { ForbiddenError } from '../../../core/shared/policy'
import {
  crmAppointment,
  crmConsultationRequest,
  crmNote,
  crmNoteLink,
} from '../../server/db/schema'
import {
  createAppointment,
  deleteAppointment,
  listAppointments,
  updateAppointment,
} from '../../server/services/appointments'
import {
  createConsultationRequest,
  listConsultations,
  updateConsultationStatus,
} from '../../server/services/consultations'
import {
  addNoteLink,
  createNote,
  deleteNote,
  listNotes,
  removeNoteLink,
} from '../../server/services/notes'
import {
  createTeam,
  getBoard,
  getMeta,
  listTeamsForTable,
  moveTeam,
  updateTeam,
} from '../../server/services/teams'
import { teamCreateSchema, teamListQuerySchema } from '../../shared/schemas'

/**
 * CRM rules against a real PostgreSQL with the unprivileged runtime role:
 * what founders must never see, what they may trigger, and tenant isolation.
 */
const app = connectAsApp()
const owner = connectAsOwner()

interface Fixture {
  orgId: string
  teamIds: Record<string, string>
  phaseIds: string[]
  users: Record<string, { id: string; name: string; email: string }>
}
let nord: Fixture
let sued: Fixture

async function loadFixture(slug: string): Promise<Fixture> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const teams = await owner.db.select().from(team).where(eq(team.organizationId, org!.id))
  const phases = await owner.db
    .select()
    .from(teamPhase)
    .where(eq(teamPhase.organizationId, org!.id))
    .orderBy(asc(teamPhase.position))
  const members = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, org!.id))
  return {
    orgId: org!.id,
    teamIds: Object.fromEntries(teams.map((t) => [t.name, t.id])),
    phaseIds: phases.map((phase) => phase.id),
    users: Object.fromEntries(members.map((m) => [m.email.split('@')[0]!, m])),
  }
}

async function contextFor(fixture: Fixture, key: string): Promise<RequestContext> {
  const result = await buildContext(app.db, modules, fixture.users[key]!)
  if (result === 'no_membership') throw new Error(`no membership for ${key}`)
  return result
}

/** Runs a service call in a tenant transaction of the given actor. */
function as<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) {
  return withTenant(app.db, ctx.scope, fn)
}

let advisor: RequestContext
let founder: RequestContext
let otherFounder: RequestContext
let suedAdvisor: RequestContext

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  otherFounder = await contextFor(nord, 'team2')
  suedAdvisor = await contextFor(sued, 'beratung')
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('row level security on CRM tables', () => {
  it('shows nothing without an organization context', async () => {
    expect(await app.db.select().from(crmNote)).toHaveLength(0)
    expect(await app.db.select().from(crmAppointment)).toHaveLength(0)
    expect(await app.db.select().from(crmConsultationRequest)).toHaveLength(0)
  })

  it('confines every table to the organization in context', async () => {
    const notes = await withTenant(app.db, { organizationId: sued.orgId }, (tx) =>
      tx.select().from(crmNote),
    )
    const appointments = await withTenant(app.db, { organizationId: sued.orgId }, (tx) =>
      tx.select().from(crmAppointment),
    )
    expect(notes.length).toBeGreaterThan(0)
    expect(appointments.length).toBeGreaterThan(0)
    expect(notes.every((row) => row.organizationId === sued.orgId)).toBe(true)
    expect(appointments.every((row) => row.organizationId === sued.orgId)).toBe(true)
  })
})

describe('internal notes', () => {
  it('lets the advisory team write and read notes', async () => {
    const teamId = nord.teamIds.SolarSense!
    const created = await as(advisor, (tx) =>
      createNote(tx, advisor, teamId, { body: 'Testnotiz' }),
    )
    expect(created).toMatchObject({ teamId, authorName: advisor.user.name, body: 'Testnotiz' })

    const notes = await as(advisor, (tx) => listNotes(tx, advisor, teamId))
    expect(notes[0]!.id).toBe(created.id)
    expect(notes.length).toBeGreaterThan(1)
  })

  it('never shows notes to founders – not even for their own team', async () => {
    const own = nord.teamIds.SolarSense!
    await expect(as(founder, (tx) => listNotes(tx, founder, own))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      as(founder, (tx) => createNote(tx, founder, own, { body: 'x' })),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const [note] = await owner.db.select().from(crmNote).where(eq(crmNote.teamId, own))
    await expect(as(founder, (tx) => deleteNote(tx, founder, note!.id))).rejects.toMatchObject({
      code: 'note_not_found',
    })
    expect(founder.canAccess('crm.note.read')).toBe(false)
  })

  it("treats another organization's team and notes as not found", async () => {
    const foreignTeam = sued.teamIds.HafenLogik!
    await expect(as(advisor, (tx) => listNotes(tx, advisor, foreignTeam))).rejects.toMatchObject({
      code: 'team_not_found',
    })
    await expect(
      as(advisor, (tx) => createNote(tx, advisor, foreignTeam, { body: 'x' })),
    ).rejects.toMatchObject({ code: 'team_not_found' })

    const [foreignNote] = await owner.db
      .select()
      .from(crmNote)
      .where(eq(crmNote.teamId, foreignTeam))
    await expect(
      as(advisor, (tx) => deleteNote(tx, advisor, foreignNote!.id)),
    ).rejects.toMatchObject({
      code: 'note_not_found',
    })
  })
})

describe('links on notes (N1)', () => {
  const input = { title: 'Gesprächsprotokoll', url: 'https://cloud.nordstadt.example/s/protokoll' }

  it('lets the advisory team attach, list and remove links; they go with the note', async () => {
    const teamId = nord.teamIds.SolarSense!
    const note = await as(advisor, (tx) =>
      createNote(tx, advisor, teamId, { body: 'Notiz mit Protokoll' }),
    )
    expect(note.links).toEqual([])
    const added = await as(advisor, (tx) => addNoteLink(tx, advisor, note.id, input))
    expect(added).toMatchObject({ ...input, removable: true })

    const listed = await as(advisor, (tx) => listNotes(tx, advisor, teamId))
    expect(listed.find((row) => row.id === note.id)!.links).toEqual([added])

    await as(advisor, (tx) => removeNoteLink(tx, advisor, note.id, added.id))
    await expect(
      as(advisor, (tx) => removeNoteLink(tx, advisor, note.id, added.id)),
    ).rejects.toMatchObject({ code: 'link_not_found' })

    const again = await as(advisor, (tx) => addNoteLink(tx, advisor, note.id, input))
    await as(advisor, (tx) => deleteNote(tx, advisor, note.id))
    const left = await owner.db.select().from(crmNoteLink).where(eq(crmNoteLink.id, again.id))
    expect(left).toHaveLength(0)
  })

  it('keeps founders and other organizations out', async () => {
    const [own] = await owner.db
      .select()
      .from(crmNote)
      .where(eq(crmNote.teamId, nord.teamIds.SolarSense!))
    await expect(
      as(founder, (tx) => addNoteLink(tx, founder, own!.id, input)),
    ).rejects.toMatchObject({ code: 'note_not_found' })
    await expect(
      as(suedAdvisor, (tx) => addNoteLink(tx, suedAdvisor, own!.id, input)),
    ).rejects.toMatchObject({ code: 'note_not_found' })

    const [seeded] = await owner.db.select().from(crmNoteLink)
    expect(seeded).toBeDefined()
    await expect(
      as(suedAdvisor, (tx) => removeNoteLink(tx, suedAdvisor, seeded!.noteId, seeded!.id)),
    ).rejects.toMatchObject({ code: 'note_not_found' })
    const suedLinks = await withTenant(app.db, { organizationId: sued.orgId }, (tx) =>
      tx.select().from(crmNoteLink),
    )
    expect(suedLinks.every((row) => row.organizationId === sued.orgId)).toBe(true)
  })
})

describe('appointments', () => {
  it('shows founders only released appointments of their own team', async () => {
    const all = await as(advisor, (tx) => listAppointments(tx, advisor))
    const own = await as(founder, (tx) => listAppointments(tx, founder))

    expect(all.some((a) => !a.visibleToTeam)).toBe(true)
    expect(all.some((a) => a.teamId === null)).toBe(true)
    expect(all.some((a) => a.teamName === 'MediTrack')).toBe(true)

    expect(own.length).toBeGreaterThan(0)
    expect(own.every((a) => a.visibleToTeam && a.teamId === nord.teamIds.SolarSense)).toBe(true)
  })

  it('filters by calendar days of the platform time zone', async () => {
    const created = await as(advisor, (tx) =>
      createAppointment(tx, advisor, {
        teamId: nord.teamIds.GreenLoop!,
        title: 'Spätabends',
        description: '',
        kind: 'event',
        // 23:30 on 15 January in Berlin.
        startsAt: '2031-01-15T22:30:00.000Z',
        endsAt: null,
        location: '',
        visibleToTeam: true,
      }),
    )
    const sameDay = await as(advisor, (tx) =>
      listAppointments(tx, advisor, { from: '2031-01-15', to: '2031-01-15' }),
    )
    const nextDay = await as(advisor, (tx) =>
      listAppointments(tx, advisor, { from: '2031-01-16', to: '2031-01-16' }),
    )
    expect(sameDay.map((a) => a.id)).toEqual([created.id])
    expect(nextDay).toHaveLength(0)
  })

  it('keeps management with the advisory team', async () => {
    const input = {
      teamId: nord.teamIds.SolarSense!,
      title: 'Eigener Termin',
      description: '',
      kind: 'consultation',
      startsAt: '2031-02-01T09:00:00.000Z',
      endsAt: null,
      location: '',
      visibleToTeam: true,
    } as const
    await expect(as(founder, (tx) => createAppointment(tx, founder, input))).rejects.toBeInstanceOf(
      ForbiddenError,
    )

    const created = await as(advisor, (tx) => createAppointment(tx, advisor, input))
    await expect(
      as(founder, (tx) => updateAppointment(tx, founder, created.id, { title: 'gekapert' })),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(founder, (tx) => deleteAppointment(tx, founder, created.id)),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const hidden = await as(advisor, (tx) =>
      updateAppointment(tx, advisor, created.id, { visibleToTeam: false, title: 'Intern' }),
    )
    expect(hidden).toMatchObject({ title: 'Intern', visibleToTeam: false })
    // Once hidden, the appointment does not exist for the founder.
    await expect(
      as(founder, (tx) => deleteAppointment(tx, founder, created.id)),
    ).rejects.toMatchObject({
      code: 'appointment_not_found',
    })
    await as(advisor, (tx) => deleteAppointment(tx, advisor, created.id))
  })

  it('rejects an end before the start and foreign teams', async () => {
    const [existing] = await as(advisor, (tx) => listAppointments(tx, advisor, { limit: 1 }))
    await expect(
      as(advisor, (tx) =>
        updateAppointment(tx, advisor, existing!.id, { endsAt: '2000-01-01T00:00:00.000Z' }),
      ),
    ).rejects.toMatchObject({ code: 'end_before_start' })
    await expect(
      as(advisor, (tx) =>
        updateAppointment(tx, advisor, existing!.id, { teamId: sued.teamIds.HafenLogik! }),
      ),
    ).rejects.toMatchObject({ code: 'team_not_found' })
    await expect(
      as(founder, (tx) => listAppointments(tx, founder, { teamId: nord.teamIds.MediTrack! })),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('consultation requests', () => {
  it('turns a founder request into an internal task for the advisory team', async () => {
    const teamId = nord.teamIds.SolarSense!
    const created = await as(founder, (tx) =>
      createConsultationRequest(tx, founder, {
        teamId,
        source: 'assistant',
        reason: 'legal_tax',
        summary: 'Frage zur Umsatzsteuer bei Hardware mit App-Abo.',
      }),
    )

    const [linked] = await owner.db.select().from(task).where(eq(task.id, created.taskId))
    expect(linked).toMatchObject({
      organizationId: nord.orgId,
      teamId,
      kind: 'consultation',
      audience: 'advisors',
      status: 'open',
      sourceType: 'assistant_escalation',
      sourceId: created.id,
      title: 'Gesprächsanfrage: SolarSense',
    })
    expect(linked!.dueDate).not.toBeNull()

    // The founder sees the request, but not the internal task.
    const founderTasks = await as(founder, (tx) => listTasks(tx, founder))
    expect(founderTasks.some((t) => t.id === created.taskId)).toBe(false)
    const advisorTasks = await as(advisor, (tx) => listTasks(tx, advisor))
    expect(advisorTasks.some((t) => t.id === created.taskId)).toBe(true)

    const own = await as(founder, (tx) => listConsultations(tx, founder))
    expect(own.find((r) => r.id === created.id)).toMatchObject({
      status: 'open',
      source: 'assistant',
      teamName: 'SolarSense',
    })
  })

  it('lets founders ask only for their own team', async () => {
    const input = {
      source: 'manual',
      reason: 'general',
      summary: 'Bitte um ein Gespräch.',
    } as const
    await expect(
      as(founder, (tx) =>
        createConsultationRequest(tx, founder, { ...input, teamId: nord.teamIds.MediTrack! }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(founder, (tx) =>
        createConsultationRequest(tx, founder, { ...input, teamId: sued.teamIds.HafenLogik! }),
      ),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })

  it('shows founders only the requests of their own team', async () => {
    const seen = await as(otherFounder, (tx) => listConsultations(tx, otherFounder))
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((r) => r.teamName === 'MediTrack')).toBe(true)

    const all = await as(advisor, (tx) => listConsultations(tx, advisor, { pending: true }))
    expect(new Set(all.map((r) => r.teamName)).size).toBeGreaterThan(1)
    expect(await as(suedAdvisor, (tx) => listConsultations(tx, suedAdvisor))).toHaveLength(0)
  })

  it('lets only the advisory team resolve requests and keeps the task in sync', async () => {
    const created = await as(otherFounder, (tx) =>
      createConsultationRequest(tx, otherFounder, {
        teamId: nord.teamIds.MediTrack!,
        source: 'manual',
        reason: 'funding',
        summary: 'Welche Förderung passt zu uns?',
      }),
    )
    await expect(
      as(otherFounder, (tx) => updateConsultationStatus(tx, otherFounder, created.id, 'done')),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(suedAdvisor, (tx) => updateConsultationStatus(tx, suedAdvisor, created.id, 'done')),
    ).rejects.toMatchObject({ code: 'consultation_not_found' })

    const scheduled = await as(advisor, (tx) =>
      updateConsultationStatus(tx, advisor, created.id, 'scheduled'),
    )
    expect(scheduled).toMatchObject({ status: 'scheduled', resolvedAt: null })
    let [linked] = await owner.db.select().from(task).where(eq(task.id, created.taskId))
    expect(linked!.status).toBe('in_progress')

    const done = await as(advisor, (tx) =>
      updateConsultationStatus(tx, advisor, created.id, 'done'),
    )
    expect(done.status).toBe('done')
    expect(done.resolvedAt).not.toBeNull()
    ;[linked] = await owner.db.select().from(task).where(eq(task.id, created.taskId))
    expect(linked).toMatchObject({ status: 'done' })
    expect(linked!.completedAt).not.toBeNull()
  })
})

describe('team table and Kanban board', () => {
  const query = (input: Record<string, unknown> = {}) => teamListQuerySchema.parse(input)

  it('paginates, sorts and filters on the server', async () => {
    const first = await as(advisor, (tx) =>
      listTeamsForTable(tx, advisor, query({ pageSize: 2, sort: 'name', order: 'asc' })),
    )
    expect(first.total).toBeGreaterThanOrEqual(5)
    expect(first.items.map((t) => t.name)).toEqual(['AquaSense', 'GreenLoop'])

    const last = await as(advisor, (tx) =>
      listTeamsForTable(tx, advisor, query({ pageSize: 2, sort: 'name', order: 'desc' })),
    )
    expect(last.items[0]!.name).toBe('SolarSense')

    const searched = await as(advisor, (tx) =>
      listTeamsForTable(tx, advisor, query({ q: 'solar' })),
    )
    expect(searched.items.map((t) => t.name)).toEqual(['SolarSense'])
    expect(searched.total).toBe(1)
    expect(searched.items[0]).toMatchObject({ memberCount: 2, phaseName: 'Konzept & Validierung' })
    expect(searched.items[0]!.openTaskCount).toBeGreaterThan(0)

    const literal = await as(advisor, (tx) => listTeamsForTable(tx, advisor, query({ q: '%' })))
    expect(literal.total).toBe(0)

    const byPhase = await as(advisor, (tx) =>
      listTeamsForTable(tx, advisor, query({ phaseId: nord.phaseIds[0] })),
    )
    expect(byPhase.items.map((t) => t.name)).toEqual(['LinguaBridge'])
  })

  it('is closed to founders and never shows other organizations', async () => {
    await expect(
      as(founder, (tx) => listTeamsForTable(tx, founder, query())),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(as(founder, (tx) => getBoard(tx, founder))).rejects.toBeInstanceOf(ForbiddenError)

    const sueden = await as(suedAdvisor, (tx) =>
      listTeamsForTable(tx, suedAdvisor, query({ pageSize: 100 })),
    )
    expect(sueden.items.map((t) => t.name).sort()).toEqual(['ByteBäckerei', 'HafenLogik'])

    const meta = await as(suedAdvisor, (tx) => getMeta(tx, suedAdvisor))
    expect(meta.phases).toHaveLength(sued.phaseIds.length)
    expect(meta.advisors.map((a) => a.name).sort()).toEqual(['Dilara Kaya', 'Henrik Voss'])
  })

  it('creates teams in the first phase and validates references under RLS', async () => {
    const created = await as(advisor, (tx) =>
      createTeam(tx, advisor, teamCreateSchema.parse({ name: 'Neues Team' })),
    )
    const [row] = await owner.db.select().from(team).where(eq(team.id, created.id))
    expect(row).toMatchObject({
      organizationId: nord.orgId,
      phaseId: nord.phaseIds[0],
      status: 'active',
    })

    await expect(
      as(advisor, (tx) =>
        createTeam(tx, advisor, teamCreateSchema.parse({ name: 'X', phaseId: sued.phaseIds[0] })),
      ),
    ).rejects.toMatchObject({ code: 'phase_not_found' })
    await expect(
      as(advisor, (tx) =>
        createTeam(
          tx,
          advisor,
          teamCreateSchema.parse({ name: 'X', leadAdvisorId: nord.users.team!.id }),
        ),
      ),
    ).rejects.toMatchObject({ code: 'advisor_not_found' })
    await expect(
      as(founder, (tx) => createTeam(tx, founder, teamCreateSchema.parse({ name: 'X' }))),
    ).rejects.toBeInstanceOf(ForbiddenError)

    await as(advisor, (tx) =>
      updateTeam(tx, advisor, created.id, { status: 'archived', tagline: 'weg' }),
    )
    const board = await as(advisor, (tx) => getBoard(tx, advisor))
    expect(board.columns.flatMap((c) => c.items).some((t) => t.id === created.id)).toBe(false)
    await expect(
      as(advisor, (tx) => updateTeam(tx, advisor, sued.teamIds.HafenLogik!, { name: 'gekapert' })),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })

  it('moves a team to a position inside a phase and renumbers the column', async () => {
    const target = nord.phaseIds[2]!
    const names = async () => {
      const board = await as(advisor, (tx) => getBoard(tx, advisor))
      return board.columns.find((c) => c.id === target)!.items.map((t) => t.name)
    }
    expect(await names()).toEqual(['SolarSense'])

    await as(advisor, (tx) =>
      moveTeam(tx, advisor, nord.teamIds.MediTrack!, { phaseId: target, position: 0 }),
    )
    expect(await names()).toEqual(['MediTrack', 'SolarSense'])

    const moved = await as(advisor, (tx) =>
      moveTeam(tx, advisor, nord.teamIds.GreenLoop!, { phaseId: target, position: 1 }),
    )
    expect(moved.position).toBe(1)
    expect(await names()).toEqual(['MediTrack', 'GreenLoop', 'SolarSense'])

    // Reorder inside the column; positions past the end are clamped.
    await as(advisor, (tx) =>
      moveTeam(tx, advisor, nord.teamIds.MediTrack!, { phaseId: target, position: 99 }),
    )
    expect(await names()).toEqual(['GreenLoop', 'SolarSense', 'MediTrack'])
  })

  it('refuses moves by founders and into other organizations', async () => {
    const own = nord.teamIds.SolarSense!
    await expect(
      as(founder, (tx) => moveTeam(tx, founder, own, { phaseId: nord.phaseIds[0]!, position: 0 })),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(advisor, (tx) => moveTeam(tx, advisor, own, { phaseId: sued.phaseIds[0]!, position: 0 })),
    ).rejects.toMatchObject({ code: 'phase_not_found' })
    await expect(
      as(advisor, (tx) =>
        moveTeam(tx, advisor, sued.teamIds.HafenLogik!, {
          phaseId: nord.phaseIds[0]!,
          position: 0,
        }),
      ),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })
})
