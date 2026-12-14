import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { auditLog, membership, organization, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import type { DownloadFile } from '../../../core/server/services/download'
import { ForbiddenError } from '../../../core/shared/policy'
import { LIST_EXPORTED_ACTION } from '../../../transfer/server/services/list-export'
import assistantMessages from '../../../assistant/i18n/locales/de.json'
import { listAppointments } from '../../server/services/appointments'
import { registerConsultationReasons } from '../../server/services/consultation-reasons'
import { listConsultations } from '../../server/services/consultations'
import {
  exportAppointmentList,
  exportConsultationList,
  exportTeamList,
} from '../../server/services/list-export'
import { listTeamsForTable } from '../../server/services/teams'

/**
 * List exports of the CRM (J1) against a real PostgreSQL with the runtime
 * role: the file holds exactly what the page shows – all pages, the same
 * filters, only what the caller may read – and every export is logged.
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

const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)

interface ListJson {
  list: string
  title: string
  columns: Array<{ key: string; label: string }>
  filters: Record<string, unknown>
  rows: Array<Record<string, unknown>>
}
const json = (file: DownloadFile) => JSON.parse(file.body.toString()) as ListJson

let advisor: RequestContext
let founder: RequestContext // Lena, SolarSense
let suedAdvisor: RequestContext

beforeAll(async () => {
  // As the assistant's Nitro plugin does at runtime.
  registerConsultationReasons({ de: assistantMessages.crm.consultations.reasons })
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  suedAdvisor = await contextFor(sued, 'beratung')
})

afterAll(async () => {
  await owner.db.delete(auditLog).where(eq(auditLog.action, LIST_EXPORTED_ACTION))
  await app.close()
  await owner.close()
})

const teamQuery = { sort: 'name', order: 'asc', format: 'json' } as const

describe('team list', () => {
  it('contains every team of the table, not only the first page', async () => {
    const file = await as(advisor, (db) => exportTeamList(db, advisor, teamQuery))
    const page = await as(advisor, (db) =>
      listTeamsForTable(db, advisor, { ...teamQuery, page: 1, pageSize: 1 }),
    )
    const rows = json(file).rows
    expect(page.total).toBeGreaterThan(1)
    expect(rows).toHaveLength(page.total)
    expect(rows.map((row) => row.name)).toEqual(expect.arrayContaining(['SolarSense', 'MediTrack']))
    expect(rows.map((row) => row.name)).not.toContain('HafenLogik')
    expect(file.fileName).toMatch(/^gruendungsteams-\d{4}-\d{2}-\d{2}\.json$/)
  })

  it('applies search and filters of the table', async () => {
    const file = await as(advisor, (db) =>
      exportTeamList(db, advisor, { ...teamQuery, q: 'solar', status: 'active' }),
    )
    const rows = json(file).rows
    expect(rows.map((row) => row.name)).toEqual(['SolarSense'])
    expect(rows[0]!.status).toBe('Aktiv')
  })

  it('names list, columns and coded values in the language of the caller', async () => {
    const english: RequestContext = { ...advisor, locale: 'en' }
    const file = await as(english, (db) =>
      exportTeamList(db, english, { ...teamQuery, q: 'solar', status: 'active' }),
    )
    expect(file.fileName).toMatch(/^startup-teams-\d{4}-\d{2}-\d{2}\.json$/)
    const list = json(file)
    expect(list.title).toBe('Startup teams')
    expect(list.columns.find((column) => column.key === 'openTaskCount')?.label).toBe('Open tasks')
    expect(list.rows[0]).toMatchObject({ name: 'SolarSense', status: 'Active' })

    const csv = await as(english, (db) =>
      exportTeamList(db, english, { ...teamQuery, format: 'csv' }),
    )
    expect(csv.body.toString().split('\r\n')[0]).toBe(
      '\ufeffTeam;Short description;Phase;University;Advisor;Status;Members;Open tasks;Created on',
    )
  })

  it('stays inside the organization and is for the advisory team only', async () => {
    const file = await as(suedAdvisor, (db) => exportTeamList(db, suedAdvisor, teamQuery))
    expect(json(file).rows.map((row) => row.name)).not.toContain('SolarSense')
    await expect(
      as(founder, (db) => exportTeamList(db, founder, teamQuery)),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('logs the export without the search term', async () => {
    await as(advisor, (db) => exportTeamList(db, advisor, { ...teamQuery, q: 'Solar' }))
    const entries = await owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, LIST_EXPORTED_ACTION), eq(auditLog.actorId, advisor.user.id)))
    const entry = entries.find(
      (row) => (row.meta as { filters?: { search?: boolean } }).filters?.search === true,
    )
    expect(entry?.organizationId).toBe(nord.orgId)
    expect(entry?.meta).toMatchObject({ list: 'crm.teams', format: 'json', rows: 1 })
    expect(JSON.stringify(entry?.meta)).not.toContain('Solar')
  })
})

describe('appointments', () => {
  it('gives founders only what their calendar shows', async () => {
    const visible = await as(founder, (db) => listAppointments(db, founder, { limit: 10_000 }))
    const file = await as(founder, (db) => exportAppointmentList(db, founder, { format: 'json' }))
    const rows = json(file).rows
    expect(rows).toHaveLength(visible.length)
    expect(rows.every((row) => row.team === 'SolarSense' || row.team === null)).toBe(true)
    expect(rows.every((row) => row.visibleToTeam === true)).toBe(true)
  })

  it('limits the period for the advisory team', async () => {
    const all = json(
      await as(advisor, (db) => exportAppointmentList(db, advisor, { format: 'json' })),
    ).rows
    expect(all.length).toBeGreaterThan(1)
    const first = String(all[0]!.startsAt)
    const day = first.slice(0, 10)
    const file = await as(advisor, (db) =>
      exportAppointmentList(db, advisor, { format: 'json', from: day, to: day }),
    )
    expect(json(file).rows.length).toBeLessThan(all.length)
    expect(json(file).filters).toEqual({ from: day, to: day })
  })
})

describe('consultation requests', () => {
  it('uses the filter of the page and the founders’ own team only', async () => {
    const pending = await as(advisor, (db) => listConsultations(db, advisor, { pending: true }))
    const file = await as(advisor, (db) =>
      exportConsultationList(db, advisor, { format: 'json', pending: 'true' }),
    )
    expect(json(file).rows).toHaveLength(pending.length)

    const own = json(
      await as(founder, (db) => exportConsultationList(db, founder, { format: 'json' })),
    ).rows
    expect(own.every((row) => row.team === 'SolarSense')).toBe(true)
  })

  it('names the topic instead of the code', async () => {
    const rows = json(
      await as(advisor, (db) => exportConsultationList(db, advisor, { format: 'json' })),
    ).rows
    // Seeded: MediTrack asks about legal questions.
    expect(rows).toContainEqual(
      expect.objectContaining({ team: 'MediTrack', reason: 'Recht und Steuern' }),
    )
    expect(rows.some((row) => row.reason === 'legal')).toBe(false)
  })

  it('names the topic in the language of the caller', async () => {
    const english: RequestContext = { ...advisor, locale: 'en' }
    const list = json(
      await as(english, (db) => exportConsultationList(db, english, { format: 'json' })),
    )
    expect(list.title).toBe('Consultation requests')
    expect(list.rows).toContainEqual(
      expect.objectContaining({ team: 'MediTrack', reason: 'Law and tax' }),
    )
  })
})
