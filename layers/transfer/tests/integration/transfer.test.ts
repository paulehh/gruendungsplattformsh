import { and, eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { readZip } from '../../../../tests/helpers/zip'
import { adminExportSource } from '../../../admin/server/services/data-export'
import { aiConversation, aiMessage } from '../../../assistant/server/db/schema'
import { assistantExportSource } from '../../../assistant/server/services/data-export'
import { canvasExportSource } from '../../../canvas/server/services/data-export'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { auditLog, membership, organization, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { DomainError } from '../../../core/shared/errors'
import { ForbiddenError } from '../../../core/shared/policy'
import { crmExportSource } from '../../../crm/server/services/data-export'
import { financeExportSource } from '../../../finance/server/services/data-export'
import { ipExportSource } from '../../../ip/server/services/data-export'
import { knowledgeExportSource } from '../../../knowledge/server/services/data-export'
import { leadsExportSource } from '../../../leads/server/services/data-export'
import { newsExportSource } from '../../../news/server/services/data-export'
import { readinessExportSource } from '../../../readiness/server/services/data-export'
import { coreExportSource } from '../../server/services/builtin-sources'
import { clearExportSources, registerExportSource } from '../../server/services/sources'
import {
  createSubjectAccess,
  listSubjects,
  loadSubject,
  previewSubjectAccess,
} from '../../server/services/subject-access'
import {
  createTeamPackage,
  listExportableTeams,
  previewTeamPackage,
} from '../../server/services/team-export'

/**
 * Subject access and team package against a real PostgreSQL with the
 * runtime role: only admins create an access, it stays inside the own
 * organization; team packages contain only what the caller may read.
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

let admin: RequestContext
let advisor: RequestContext
let founder: RequestContext // Lena, SolarSense
let suedAdmin: RequestContext
let suedFounder: RequestContext

beforeAll(async () => {
  clearExportSources()
  for (const source of [
    coreExportSource,
    adminExportSource,
    crmExportSource,
    readinessExportSource,
    knowledgeExportSource,
    assistantExportSource,
    canvasExportSource,
    ipExportSource,
    newsExportSource,
    leadsExportSource,
    financeExportSource,
  ]) {
    registerExportSource(source)
  }
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  admin = await contextFor(nord, 'admin')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  suedAdmin = await contextFor(sued, 'admin')
  suedFounder = await contextFor(sued, 'team')
})

afterAll(async () => {
  // The audit entries of this file; other tests count the audit trail.
  await owner.db.delete(auditLog).where(like(auditLog.action, 'transfer.%'))
  clearExportSources()
  await app.close()
  await owner.close()
})

async function expectDomainError(promise: Promise<unknown>, code: string, status: number) {
  const error = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(DomainError)
  expect((error as DomainError).code).toBe(code)
  expect((error as DomainError).status).toBe(status)
}

describe('subject access', () => {
  it('lists the people of the own organization only', async () => {
    const people = await as(admin, (db) => listSubjects(db, admin))
    const emails = people.map((person) => person.email)
    expect(emails).toContain('team@nordstadt.example')
    expect(emails).not.toContain('team@suedhafen.example')
    expect(people.every((person) => ['active', 'deactivated'].includes(person.status))).toBe(true)
  })

  it('is for admins only', async () => {
    const lena = nord.users.team!.id
    await expect(as(advisor, (db) => listSubjects(db, advisor))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      as(founder, (db) => createSubjectAccess(db, founder, lena)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(advisor, (db) => previewSubjectAccess(db, advisor, lena)),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('does not find people of another organization (404)', async () => {
    await expectDomainError(
      as(admin, (db) => loadSubject(db, admin, sued.users.team!.id)),
      'subject_not_found',
      404,
    )
    await expectDomainError(
      as(suedAdmin, (db) => createSubjectAccess(db, suedAdmin, nord.users.team!.id)),
      'subject_not_found',
      404,
    )
  })

  it('collects the person’s data from all modules', async () => {
    const preview = await as(admin, (db) => previewSubjectAccess(db, admin, nord.users.team!.id))
    const count = (id: string) => preview.tables.find((table) => table.id === id)?.count
    expect(preview.about.name).toBe('Lena Hoffmann')
    expect(count('core.account')).toBe(1)
    expect(count('core.membership')).toBe(1)
    expect(count('core.team_members')).toBeGreaterThanOrEqual(1)
    // The advisory team's internal notes about SolarSense concern Lena (Art. 15).
    expect(count('crm.notes_about_teams')).toBeGreaterThanOrEqual(2)
    const modulesWithTables = new Set(preview.tables.map((table) => table.id.split('.')[0]))
    for (const id of ['core', 'crm', 'readiness', 'knowledge', 'assistant', 'canvas', 'ip']) {
      expect(modulesWithTables.has(id), id).toBe(true)
    }
    for (const id of ['news', 'leads', 'finance']) expect(modulesWithTables.has(id), id).toBe(true)
  })

  it('lists the links to files the person added (N1)', async () => {
    const preview = await as(admin, (db) =>
      previewSubjectAccess(db, admin, nord.users.beratung!.id),
    )
    const count = (id: string) => preview.tables.find((table) => table.id === id)?.count
    expect(count('core.links')).toBeGreaterThanOrEqual(2)
    expect(count('crm.note_links')).toBeGreaterThanOrEqual(1)
  })

  it('includes modules that are switched off', async () => {
    const withoutLeads = { ...admin, isModuleEnabled: (id: string) => id !== 'leads' }
    const preview = await as(admin, (db) =>
      previewSubjectAccess(db, withoutLeads, nord.users.team!.id),
    )
    expect(preview.tables.some((table) => table.id === 'leads.contacts')).toBe(true)
  })

  it('builds the package without secrets and logs it', async () => {
    const lena = nord.users.team!
    const file = await as(admin, (db) => createSubjectAccess(db, admin, lena.id))
    expect(file.fileName).toMatch(/^datenauskunft-lena-hoffmann-\d{4}-\d{2}-\d{2}\.zip$/)
    const files = readZip(file.body)
    const json = files.get('daten.json')!
    expect(json).toContain(lena.email)
    expect(json).toContain('Erstgespräch')
    // Never password hashes, session tokens or token hashes.
    expect(json).not.toMatch(/"password"|"token"|tokenHash|token_hash/)
    expect(files.get('LIESMICH.txt')).toContain('Art. 15')

    const [entry] = await owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'transfer.subject_access.created'), eq(auditLog.entityId, lena.id)),
      )
    expect(entry?.actorId).toBe(nord.users.admin!.id)
    expect(entry?.organizationId).toBe(nord.orgId)
  })

  it('keeps the contents of the person’s AI conversations private', async () => {
    const lena = nord.users.team!.id
    const [conversation] = await owner.db
      .insert(aiConversation)
      .values({ organizationId: nord.orgId, userId: lena, title: 'Geheimer Titel' })
      .returning()
    try {
      await owner.db.insert(aiMessage).values({
        organizationId: nord.orgId,
        conversationId: conversation!.id,
        role: 'user',
        content: 'Geheimer Inhalt',
      })
      const file = await as(admin, (db) => createSubjectAccess(db, admin, lena))
      const files = readZip(file.body)
      const json = files.get('daten.json')!
      expect(json).not.toContain('Geheimer')
      const table = JSON.parse(json).tables.find(
        (entry: { id: string }) => entry.id === 'assistant.conversations',
      )
      expect(table.rows.some((row: { messages: number }) => row.messages === 1)).toBe(true)
      expect(files.get('LIESMICH.txt')).toContain('Gespräche mit dem KI-Assistenten sind privat')
    } finally {
      await owner.db.delete(aiConversation).where(eq(aiConversation.id, conversation!.id))
    }
  })

  it('names the logged subject access in the next access of that person', async () => {
    const lena = nord.users.team!.id
    const file = await as(admin, (db) => createSubjectAccess(db, admin, lena))
    const json = JSON.parse(readZip(file.body).get('daten.json')!)
    const audit = json.tables.find((table: { id: string }) => table.id === 'core.audit_log')
    expect(
      audit.rows.some((row: { action: string }) => row.action === 'Datenauskunft erstellt'),
    ).toBe(true)
  })

  it('is written in the language of the admin who creates it', async () => {
    const english: RequestContext = { ...admin, locale: 'en' }
    const lena = nord.users.team!.id
    // The second access names the logged first one.
    await as(english, (db) => createSubjectAccess(db, english, lena))
    const file = await as(english, (db) => createSubjectAccess(db, english, lena))
    expect(file.fileName).toMatch(/^subject-access-lena-hoffmann-\d{4}-\d{2}-\d{2}\.zip$/)
    const files = readZip(file.body)
    expect(files.get('README.txt')).toContain('Subject access request under Art. 15 GDPR')
    const tables = JSON.parse(files.get('data.json')!).tables as Array<{
      id: string
      title: string
      columns: Array<{ key: string; label: string }>
      rows: Array<Record<string, unknown>>
    }>
    const table = (id: string) => tables.find((entry) => entry.id === id)!
    expect(table('core.account').title).toBe('Account')
    expect(table('core.account').columns[1]).toMatchObject({
      key: 'email',
      label: 'E-mail address',
    })
    expect(
      table('core.audit_log').rows.some((row) => row.action === 'Subject access request created'),
    ).toBe(true)
    // Contents of the organization stay as they are.
    expect(JSON.stringify(table('crm.notes_about_teams').rows)).toContain('Erstgespräch')
  })
})

describe('team package', () => {
  it('offers founders their own team and the advisory team every team', async () => {
    const own = await as(founder, (db) => listExportableTeams(db, founder))
    expect(own.map((t) => t.name)).toEqual(['SolarSense'])
    const all = await as(advisor, (db) => listExportableTeams(db, advisor))
    expect(all.map((t) => t.name)).toEqual(expect.arrayContaining(['SolarSense', 'MediTrack']))
    expect(all.map((t) => t.name)).not.toContain('HafenLogik')
  })

  it('gives founders their team without internal notes', async () => {
    const solarsense = nord.teamIds.SolarSense!
    const preview = await as(founder, (db) => previewTeamPackage(db, founder, solarsense))
    const ids = preview.tables.map((table) => table.id)
    expect(ids).toEqual(expect.arrayContaining(['core.team', 'core.team_members', 'canvas.notes']))
    expect(ids).not.toContain('crm.notes')
    expect(ids).toContain('core.team_links')

    const file = await as(founder, (db) => createTeamPackage(db, founder, solarsense))
    const files = readZip(file.body)
    expect(file.fileName).toMatch(/^datenpaket-solarsense-/)
    expect([...files.keys()].some((name) => name.startsWith('dateien/finanzen/'))).toBe(true)
    expect(files.get('daten.json')).not.toContain('Erstgespräch')
    // Links of the team and of its tasks (N1), never those of internal notes.
    expect(files.get('daten.json')).toContain('solarsense-team')
    expect(files.get('daten.json')).toContain('interviewleitfaden')
    expect(files.get('daten.json')).not.toContain('protokoll-erstgespraech')
  })

  it('gives the advisory team the internal notes as well', async () => {
    const solarsense = nord.teamIds.SolarSense!
    const file = await as(advisor, (db) => createTeamPackage(db, advisor, solarsense))
    expect(readZip(file.body).get('daten.json')).toContain('Erstgespräch')
    expect(readZip(file.body).get('daten.json')).toContain('protokoll-erstgespraech')
  })

  it('refuses other teams (403) and other organizations (404)', async () => {
    await expect(
      as(founder, (db) => createTeamPackage(db, founder, nord.teamIds.MediTrack!)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expectDomainError(
      as(suedFounder, (db) => createTeamPackage(db, suedFounder, nord.teamIds.SolarSense!)),
      'team_not_found',
      404,
    )
  })

  it('leaves out modules that are switched off', async () => {
    const solarsense = nord.teamIds.SolarSense!
    const withoutLeads = { ...advisor, isModuleEnabled: (id: string) => id !== 'leads' }
    const preview = await as(advisor, (db) => previewTeamPackage(db, withoutLeads, solarsense))
    expect(preview.tables.some((table) => table.id.startsWith('leads.'))).toBe(false)
  })

  it('is written in the language of the person who downloads it', async () => {
    const english: RequestContext = { ...founder, locale: 'en' }
    const solarsense = nord.teamIds.SolarSense!
    const preview = await as(english, (db) => previewTeamPackage(db, english, solarsense))
    expect(preview.tables.find((table) => table.id === 'core.team')?.title).toBe('Startup team')
    const file = await as(english, (db) => createTeamPackage(db, english, solarsense))
    expect(file.fileName).toMatch(/^data-package-solarsense-/)
    const files = readZip(file.body)
    expect(files.get('README.txt')).toContain('Data package: SolarSense')
    const team = JSON.parse(files.get('data.json')!).tables.find(
      (entry: { id: string }) => entry.id === 'core.team',
    )
    expect(team.rows[0]).toMatchObject({ name: 'SolarSense', status: 'Active' })
  })

  it('logs the download', async () => {
    const solarsense = nord.teamIds.SolarSense!
    await as(founder, (db) => createTeamPackage(db, founder, solarsense))
    const entries = await owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'transfer.team_export.created'), eq(auditLog.entityId, solarsense)),
      )
    expect(entries.some((entry) => entry.actorId === nord.users.team!.id)).toBe(true)
  })
})
