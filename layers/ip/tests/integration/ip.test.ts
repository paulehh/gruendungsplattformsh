import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import {
  loadTeamContext,
  registerAiContextSource,
} from '../../../assistant/server/services/context-sources'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import {
  membership,
  organization,
  organizationModule,
  team,
  teamModule,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { addDays, todayKey } from '../../../core/shared/time'
import { ForbiddenError } from '../../../core/shared/policy'
import {
  listCalendarEntries,
  registerCalendarSource,
} from '../../../crm/server/services/calendar-sources'
import {
  loadDimensionHints,
  registerDimensionHintSource,
} from '../../../readiness/server/services/dimension-hints'
import { ipDeadline, ipDeadlineReminder, ipDocument, ipRight } from '../../server/db/schema'
import {
  createDeadline,
  deleteDeadline,
  listUpcomingDeadlines,
  updateDeadline,
} from '../../server/services/deadlines'
import {
  addDocument,
  assertCanAddDocument,
  deleteDocument,
  getDocumentForDownload,
} from '../../server/services/documents'
import {
  ipAiContextSource,
  ipCalendarSource,
  ipDimensionHintSource,
} from '../../server/services/integrations'
import type { ReminderMail } from '../../server/services/reminders'
import { runDeadlineReminders } from '../../server/services/reminders'
import {
  createRight,
  deleteRight,
  getRight,
  listRights,
  listTeamRights,
  teamStatusSummary,
  updateRight,
} from '../../server/services/rights'
import { DOCUMENTS_PER_RIGHT } from '../../shared/rights'
import {
  deadlineCreateSchema,
  rightListQuerySchema,
  upcomingQuerySchema,
} from '../../shared/schemas'

/**
 * Industrial property rights against a real PostgreSQL with the runtime
 * role: only the own team and the advisory team see a team's rights, nothing
 * crosses organizations, and reminders go out once per stage.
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

async function setModule(fixture: Fixture, moduleId: string, enabled: boolean) {
  await owner.db
    .insert(organizationModule)
    .values({ organizationId: fixture.orgId, moduleId, enabled })
    .onConflictDoUpdate({
      target: [organizationModule.organizationId, organizationModule.moduleId],
      set: { enabled },
    })
}

async function rightByTitle(title: string) {
  const [row] = await owner.db.select().from(ipRight).where(eq(ipRight.title, title))
  return row!
}

async function deadlineByTitle(title: string) {
  const [row] = await owner.db.select().from(ipDeadline).where(eq(ipDeadline.title, title))
  return row!
}

const PATENT = 'Verfahren zur Ertragsprognose für steckerfertige Solaranlagen'
const HAFEN_PATENT = 'Verfahren zur Stauplanung von Containern'

let advisor: RequestContext
let founder: RequestContext // Lena, SolarSense
let otherFounder: RequestContext // Sophie, MediTrack
let suedAdvisor: RequestContext
let patentId: string
let hafenPatentId: string

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  otherFounder = await contextFor(nord, 'team2')
  suedAdvisor = await contextFor(sued, 'beratung')
  patentId = (await rightByTitle(PATENT)).id
  hafenPatentId = (await rightByTitle(HAFEN_PATENT)).id

  // Nitro plugins do not run here: register the sources the way the plugin does.
  registerCalendarSource(ipCalendarSource)
  registerDimensionHintSource(ipDimensionHintSource)
  registerAiContextSource(ipAiContextSource)
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('row level security on ip tables', () => {
  it('shows nothing without an organization context', async () => {
    expect(await app.db.select().from(ipRight)).toHaveLength(0)
    expect(await app.db.select().from(ipDeadline)).toHaveLength(0)
    expect(await app.db.select().from(ipDeadlineReminder)).toHaveLength(0)
    expect(await app.db.select().from(ipDocument)).toHaveLength(0)
  })

  it('hides rights of other organizations (404, not 403)', async () => {
    const page = await as(suedAdvisor, (tx) =>
      listRights(tx, suedAdvisor, rightListQuerySchema.parse({})),
    )
    expect(page.items.map((item) => item.title)).toEqual([HAFEN_PATENT])
    await expect(as(suedAdvisor, (tx) => getRight(tx, suedAdvisor, patentId))).rejects.toThrow(
      'ip_right_not_found',
    )
    await expect(as(advisor, (tx) => getRight(tx, advisor, hafenPatentId))).rejects.toThrow(
      'ip_right_not_found',
    )
    await expect(
      as(suedAdvisor, (tx) =>
        createRight(tx, suedAdvisor, {
          teamId: nord.teamIds.SolarSense!,
          kind: 'patent',
          title: 'Fremd',
          status: 'idea',
        }),
      ),
    ).rejects.toThrow('team_not_found')
    const deadline = await deadlineByTitle('Stellungnahme zum Recherchebericht')
    await expect(
      as(suedAdvisor, (tx) => updateDeadline(tx, suedAdvisor, deadline.id, { done: true })),
    ).rejects.toThrow('ip_deadline_not_found')
  })
})

describe('reading', () => {
  it('lets the advisory team see and filter the rights of all teams', async () => {
    const all = await as(advisor, (tx) => listRights(tx, advisor, rightListQuerySchema.parse({})))
    expect(all.total).toBe(3)
    expect(all.items.every((item) => item.teamName === 'SolarSense')).toBe(true)
    const patents = await as(advisor, (tx) =>
      listRights(tx, advisor, rightListQuerySchema.parse({ kind: 'patent' })),
    )
    expect(patents.items.map((item) => item.title)).toEqual([PATENT])
    const search = await as(advisor, (tx) =>
      listRights(tx, advisor, rightListQuerySchema.parse({ q: 'wortmarke' })),
    )
    expect(search.items.map((item) => item.kind)).toEqual(['trademark'])
    // Wildcards in the search are taken literally.
    const literal = await as(advisor, (tx) =>
      listRights(tx, advisor, rightListQuerySchema.parse({ q: '%' })),
    )
    expect(literal.total).toBe(0)
  })

  it('shows the team its own rights with deadlines, costs and FTO notes', async () => {
    const right = await as(founder, (tx) => getRight(tx, founder, patentId))
    expect(right).toMatchObject({
      teamName: 'SolarSense',
      status: 'filed',
      office: 'DPMA',
      costsTotal: '1840.00',
    })
    expect(right.ftoNotes).toContain('DEPATISnet')
    expect(right.deadlines.map((deadline) => deadline.title)).toContain(
      'Prioritätsfrist für Nachanmeldungen (EP/PCT)',
    )
    const own = await as(founder, (tx) => listRights(tx, founder, rightListQuerySchema.parse({})))
    expect(own.total).toBe(3)
  })

  it('refuses founders of another team (403, the team exists in the same organization)', async () => {
    await expect(as(otherFounder, (tx) => getRight(tx, otherFounder, patentId))).rejects.toThrow(
      ForbiddenError,
    )
    await expect(
      as(otherFounder, (tx) => listTeamRights(tx, otherFounder, nord.teamIds.SolarSense!)),
    ).rejects.toThrow(ForbiddenError)
    const page = await as(otherFounder, (tx) =>
      listRights(tx, otherFounder, rightListQuerySchema.parse({})),
    )
    expect(page.total).toBe(0)
    const upcoming = await as(otherFounder, (tx) =>
      listUpcomingDeadlines(tx, otherFounder, upcomingQuerySchema.parse({}), todayKey()),
    )
    expect(upcoming).toEqual([])
  })

  it('lists upcoming deadlines of open rights only, overdue ones first', async () => {
    const upcoming = await as(advisor, (tx) =>
      listUpcomingDeadlines(tx, advisor, upcomingQuerySchema.parse({ days: 60 }), todayKey()),
    )
    expect(upcoming.map((deadline) => deadline.title)).toEqual([
      'Stellungnahme zum Recherchebericht',
      'Prioritätsfrist für Nachanmeldungen (EP/PCT)',
      'Markenanmeldung einreichen',
    ])
  })
})

describe('managing rights and deadlines', () => {
  let rightId: string

  it('lets the team create and edit a right of its own', async () => {
    const created = await as(otherFounder, (tx) =>
      createRight(tx, otherFounder, {
        teamId: nord.teamIds.MediTrack!,
        kind: 'trademark',
        title: 'MediTrack (Wortmarke)',
        status: 'idea',
      }),
    )
    rightId = created.id
    expect(created).toMatchObject({ teamName: 'MediTrack', deadlines: [], documents: [] })

    const updated = await as(otherFounder, (tx) =>
      updateRight(tx, otherFounder, rightId, {
        status: 'filed',
        filingDate: '2026-10-01',
        costsTotal: 290.5,
      }),
    )
    expect(updated).toMatchObject({
      status: 'filed',
      filingDate: '2026-10-01',
      costsTotal: '290.50',
    })
  })

  it('refuses another team to create or change rights', async () => {
    await expect(
      as(founder, (tx) =>
        createRight(tx, founder, {
          teamId: nord.teamIds.MediTrack!,
          kind: 'patent',
          title: 'Fremd',
          status: 'idea',
        }),
      ),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(founder, (tx) => updateRight(tx, founder, rightId, { title: 'Übernommen' })),
    ).rejects.toThrow(ForbiddenError)
    await expect(as(founder, (tx) => deleteRight(tx, founder, rightId))).rejects.toThrow(
      ForbiddenError,
    )
  })

  it('starts the reminders over when the due date moves', async () => {
    const deadline = await as(otherFounder, (tx) =>
      createDeadline(
        tx,
        otherFounder,
        rightId,
        deadlineCreateSchema.parse({ title: 'Prioritätsfrist', dueDate: '2027-04-01' }),
      ),
    )
    expect(deadline.reminderDays).toEqual([30, 7])
    await owner.db
      .insert(ipDeadlineReminder)
      .values({ organizationId: nord.orgId, deadlineId: deadline.id, daysBefore: 30 })

    // Unchanged due date: the sent stage stays.
    await as(otherFounder, (tx) =>
      updateDeadline(tx, otherFounder, deadline.id, { dueDate: '2027-04-01', note: 'Notiz' }),
    )
    expect(
      await owner.db
        .select()
        .from(ipDeadlineReminder)
        .where(eq(ipDeadlineReminder.deadlineId, deadline.id)),
    ).toHaveLength(1)

    const moved = await as(otherFounder, (tx) =>
      updateDeadline(tx, otherFounder, deadline.id, { dueDate: '2027-05-01' }),
    )
    expect(moved.dueDate).toBe('2027-05-01')
    expect(
      await owner.db
        .select()
        .from(ipDeadlineReminder)
        .where(eq(ipDeadlineReminder.deadlineId, deadline.id)),
    ).toHaveLength(0)

    const done = await as(advisor, (tx) => updateDeadline(tx, advisor, deadline.id, { done: true }))
    expect(done.done).toBe(true)
    expect(done.doneAt).not.toBeNull()
    const reopened = await as(otherFounder, (tx) =>
      updateDeadline(tx, otherFounder, deadline.id, { done: false }),
    )
    expect(reopened.doneAt).toBeNull()

    await expect(as(founder, (tx) => deleteDeadline(tx, founder, deadline.id))).rejects.toThrow(
      ForbiddenError,
    )
    await as(otherFounder, (tx) => deleteDeadline(tx, otherFounder, deadline.id))
  })

  it('handles documents with the rights of the team and a limit per right', async () => {
    const document = await as(otherFounder, (tx) =>
      addDocument(tx, otherFounder, rightId, {
        name: 'Anmeldung.pdf',
        fileKey: `ip/${rightId}/${randomUUID()}`,
        mime: 'application/pdf',
        sizeBytes: 1234,
      }),
    )
    const download = await as(advisor, (tx) => getDocumentForDownload(tx, advisor, document.id))
    expect(download).toMatchObject({ name: 'Anmeldung.pdf', mime: 'application/pdf' })
    await expect(
      as(founder, (tx) => getDocumentForDownload(tx, founder, document.id)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(suedAdvisor, (tx) => getDocumentForDownload(tx, suedAdvisor, document.id)),
    ).rejects.toThrow('ip_document_not_found')
    await expect(as(founder, (tx) => assertCanAddDocument(tx, founder, rightId))).rejects.toThrow(
      ForbiddenError,
    )

    await owner.db.insert(ipDocument).values(
      Array.from({ length: DOCUMENTS_PER_RIGHT - 1 }, (_, index) => ({
        organizationId: nord.orgId,
        rightId,
        name: `Anlage ${index}.pdf`,
        fileKey: `ip/${rightId}/${randomUUID()}`,
        mime: 'application/pdf',
        sizeBytes: 10,
      })),
    )
    await expect(
      as(otherFounder, (tx) => assertCanAddDocument(tx, otherFounder, rightId)),
    ).rejects.toThrow('ip_document_limit_reached')

    const fileKey = await as(otherFounder, (tx) => deleteDocument(tx, otherFounder, document.id))
    expect(fileKey).toBe(download.fileKey)
  })

  it('deletes a right with its deadlines and returns the document keys', async () => {
    const keys = await as(advisor, (tx) => deleteRight(tx, advisor, rightId))
    expect(keys).toHaveLength(DOCUMENTS_PER_RIGHT - 1)
    expect(await owner.db.select().from(ipDocument).where(eq(ipDocument.rightId, rightId))).toEqual(
      [],
    )
  })
})

describe('other modules', () => {
  it('shows the deadlines in the calendar of the team and the advisory team only', async () => {
    const range = { from: todayKey(), to: addDays(todayKey(), 60) }
    const entries = await as(founder, (tx) => listCalendarEntries(tx, founder, range))
    const priority = entries.find((entry) =>
      entry.title.startsWith('Prioritätsfrist für Nachanmeldungen'),
    )
    expect(priority).toMatchObject({
      sourceId: 'ip.deadlines',
      teamName: 'SolarSense',
      to: `/schutzrechte/${nord.teamIds.SolarSense}/${patentId}`,
      feedSummary: 'Frist: Prioritätsfrist für Nachanmeldungen (EP/PCT) (SolarSense)',
    })
    expect(await as(otherFounder, (tx) => listCalendarEntries(tx, otherFounder, range))).toEqual([])
    expect(
      (await as(suedAdvisor, (tx) => listCalendarEntries(tx, suedAdvisor, range))).some(
        (entry) => entry.teamName === 'SolarSense',
      ),
    ).toBe(false)
  })

  it('adds a hint to the ip dimension of the readiness model', async () => {
    const [hint] = await as(founder, (tx) =>
      loadDimensionHints(tx, founder, nord.teamIds.SolarSense!),
    )
    expect(hint).toMatchObject({
      dimensionKey: 'ip',
      count: 3,
      params: { n: 3, active: 1 },
      detailParams: { title: 'Stellungnahme zum Recherchebericht' },
    })
    expect(
      await as(otherFounder, (tx) => loadDimensionHints(tx, otherFounder, nord.teamIds.MediTrack!)),
    ).toMatchObject([{ count: 0, params: { n: 0 } }])
    const summary = await as(advisor, (tx) =>
      teamStatusSummary(tx, advisor, nord.teamIds.SolarSense!),
    )
    expect(summary.byKind).toEqual({ patent: 1, trademark: 1, design: 1 })
  })

  it('gives the assistant the rights as confidential data, with the reader’s rights', async () => {
    const items = await as(founder, (tx) => loadTeamContext(tx, founder, nord.teamIds.SolarSense!))
    const ip = items.filter((item) => item.area === 'ip')
    expect(ip.length).toBeGreaterThan(3)
    expect(ip.every((item) => item.dataClass === 'ip_confidential')).toBe(true)
    expect(ip.map((item) => item.title)).toContain(`Patent: ${PATENT}`)
    const foreign = await as(otherFounder, (tx) =>
      loadTeamContext(tx, otherFounder, nord.teamIds.SolarSense!),
    )
    expect(foreign.filter((item) => item.area === 'ip')).toEqual([])
  })

  it('disappears everywhere when the module is switched off', async () => {
    await setModule(nord, 'ip', false)
    try {
      const without = await contextFor(nord, 'team')
      const range = { from: todayKey(), to: addDays(todayKey(), 60) }
      expect(await as(without, (tx) => listCalendarEntries(tx, without, range))).toEqual([])
      expect(
        await as(without, (tx) => loadDimensionHints(tx, without, nord.teamIds.SolarSense!)),
      ).toEqual([])
    } finally {
      await setModule(nord, 'ip', true)
    }
  })
})

describe('deadline reminders', () => {
  const sent: ReminderMail[] = []
  let failing = false
  let today: string

  const run = (day: string) =>
    runDeadlineReminders({
      db: app.db,
      modules,
      today: day,
      appUrl: 'https://plattform.example',
      async send(mail) {
        if (failing) throw new Error('smtp down')
        sent.push(mail)
      },
    })

  const stages = async (title: string) => {
    const deadline = await deadlineByTitle(title)
    const rows = await owner.db
      .select({ daysBefore: ipDeadlineReminder.daysBefore })
      .from(ipDeadlineReminder)
      .where(eq(ipDeadlineReminder.deadlineId, deadline.id))
    return rows.map((row) => row.daysBefore).sort((a, b) => b - a)
  }

  beforeAll(async () => {
    // The seed places the priority deadline 25 days ahead; count from there.
    const priority = await deadlineByTitle('Prioritätsfrist für Nachanmeldungen (EP/PCT)')
    today = addDays(priority.dueDate, -25)
  })

  it('sends the reached stage to the team and its lead advisor, without the title of the right', async () => {
    const result = await run(today)
    expect(result).toMatchObject({ organizations: 1, deadlines: 1, failedMails: 0 })
    expect(sent.map((mail) => mail.to).sort()).toEqual([
      'beratung@nordstadt.example',
      'tarek@nordstadt.example',
      'team@nordstadt.example',
    ])
    for (const mail of sent) {
      expect(mail.subject).toBe('Erinnerung: Fristen bei Schutzrechten von SolarSense')
      expect(mail.text).toContain('Prioritätsfrist für Nachanmeldungen (EP/PCT) (Patent)')
      expect(mail.text).toContain(
        `https://plattform.example/schutzrechte/${nord.teamIds.SolarSense}`,
      )
      expect(mail.text).not.toContain(PATENT)
    }
    expect(await stages('Prioritätsfrist für Nachanmeldungen (EP/PCT)')).toEqual([30])
  })

  it('does not send a stage twice', async () => {
    sent.length = 0
    expect(await run(today)).toMatchObject({ deadlines: 0, mails: 0 })
    expect(sent).toEqual([])
  })

  it('releases the stage when no mail went out, so a retry sends it', async () => {
    // Stellungnahme: due in 9 days, reminders 7 and 1 days before.
    const day = addDays(today, 2)
    failing = true
    try {
      const result = await run(day)
      expect(result.failedMails).toBe(3)
      expect(result.mails).toBe(0)
    } finally {
      failing = false
    }
    expect(await stages('Stellungnahme zum Recherchebericht')).toEqual([])

    sent.length = 0
    const retry = await run(day)
    expect(retry).toMatchObject({ deadlines: 1, mails: 3, failedMails: 0 })
    expect(sent[0]!.text).toContain('Stellungnahme zum Recherchebericht')
    expect(await stages('Stellungnahme zum Recherchebericht')).toEqual([7])
  })

  it('skips people whose membership is deactivated and finished deadlines', async () => {
    const tarek = nord.users.tarek!
    const where = and(eq(membership.organizationId, nord.orgId), eq(membership.userId, tarek.id))
    await owner.db.update(membership).set({ status: 'deactivated' }).where(where)
    const stellungnahme = await deadlineByTitle('Stellungnahme zum Recherchebericht')
    await owner.db.update(ipDeadline).set({ done: true }).where(eq(ipDeadline.id, stellungnahme.id))
    try {
      sent.length = 0
      // 7 days before the priority deadline and 1 day before the finished one.
      const result = await run(addDays(today, 18))
      expect(result.deadlines).toBe(1)
      expect(sent.map((mail) => mail.to).sort()).toEqual([
        'beratung@nordstadt.example',
        'team@nordstadt.example',
      ])
      expect(sent[0]!.text).toContain('Prioritätsfrist')
      expect(sent[0]!.text).not.toContain('Stellungnahme')
    } finally {
      await owner.db.update(membership).set({ status: 'active' }).where(where)
      await owner.db
        .update(ipDeadline)
        .set({ done: false })
        .where(eq(ipDeadline.id, stellungnahme.id))
    }
  })

  it('sends nothing for organizations that switched the module off', async () => {
    await setModule(nord, 'ip', false)
    try {
      sent.length = 0
      // 1 day before the priority deadline.
      expect(await run(addDays(today, 24))).toMatchObject({ organizations: 0, mails: 0 })
      expect(sent).toEqual([])
    } finally {
      await setModule(nord, 'ip', true)
    }
    expect(await stages('Prioritätsfrist für Nachanmeldungen (EP/PCT)')).toEqual([30, 7])
  })

  it('reminds only the advisory team when the team does not have the module (M15)', async () => {
    const solar = and(
      eq(teamModule.teamId, nord.teamIds.SolarSense!),
      eq(teamModule.moduleId, 'ip'),
    )
    const [row] = await owner.db.delete(teamModule).where(solar).returning()
    try {
      sent.length = 0
      // 1 day before the priority deadline.
      expect(await run(addDays(today, 24))).toMatchObject({ deadlines: 1, mails: 1 })
      expect(sent.map((mail) => mail.to)).toEqual(['beratung@nordstadt.example'])
    } finally {
      await owner.db.insert(teamModule).values(row!)
    }
  })
})
