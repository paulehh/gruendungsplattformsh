import { and, desc, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../server/db/client'
import { withTenant } from '../../server/db/client'
import {
  auditLog,
  membership,
  organization,
  organizationModule,
  team,
  teamMember,
  teamModule,
  user,
} from '../../server/db/schema'
import type { RequestContext } from '../../server/services/context'
import { buildContext } from '../../server/services/context'
import {
  listTeamModules,
  setModuleForAllTeams,
  setTeamModule,
  teamIdsWithModule,
} from '../../server/services/team-modules'
import { DomainError } from '../../shared/errors'
import { ForbiddenError } from '../../shared/policy'

/**
 * Modules per startup team (M15) against a real PostgreSQL with the runtime
 * role: founders see a team module only for teams that have it, the advisory
 * team always; admins and advisors switch, nothing crosses organizations.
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

async function lastAudit(organizationId: string) {
  const [row] = await owner.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.organizationId, organizationId))
    .orderBy(desc(auditLog.createdAt))
    .limit(1)
  return row
}

const TEAM_MODULES = ['assistant', 'canvas', 'finance', 'ip', 'leads', 'news']

// Other test files rely on the seeded switches: keep them and put them back.
let seeded: Array<typeof teamModule.$inferSelect> = []
// A second team of Lena (SolarSense) that has only the base.
let baseTeamId: string

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  seeded = await owner.db
    .select()
    .from(teamModule)
    .where(inArray(teamModule.organizationId, [nord.orgId, sued.orgId]))
  const [created] = await owner.db
    .insert(team)
    .values({ organizationId: nord.orgId, name: 'Basis-Team (M15-Test)' })
    .returning({ id: team.id })
  baseTeamId = created!.id
  await owner.db
    .insert(teamMember)
    .values({ organizationId: nord.orgId, teamId: baseTeamId, userId: nord.users.team!.id })
})

afterAll(async () => {
  await owner.db.delete(team).where(eq(team.id, baseTeamId))
  await owner.db
    .delete(teamModule)
    .where(inArray(teamModule.organizationId, [nord.orgId, sued.orgId]))
  if (seeded.length) await owner.db.insert(teamModule).values(seeded)
  await app.close()
  await owner.close()
})

describe('what a founder sees', () => {
  it('starts new and existing teams with the base: the seed switches modules on for the demo teams', async () => {
    const rows = await owner.db
      .select({ moduleId: teamModule.moduleId })
      .from(teamModule)
      .where(eq(teamModule.teamId, nord.teamIds.SolarSense!))
    expect(rows.map((row) => row.moduleId).sort()).toEqual(TEAM_MODULES)
    const aquasense = await owner.db
      .select()
      .from(teamModule)
      .where(eq(teamModule.teamId, nord.teamIds.AquaSense!))
    expect(aquasense).toEqual([])
  })

  it('narrows team modules to the teams that have them; the base reaches every own team', async () => {
    const lena = await contextFor(nord, 'team')
    const solar = nord.teamIds.SolarSense!
    expect(lena.teams.map((t) => t.id).sort()).toEqual([solar, baseTeamId].sort())

    expect(lena.isModuleEnabled('canvas')).toBe(true)
    expect(lena.can('canvas.board.read', { teamId: solar })).toBe(true)
    expect(lena.can('canvas.board.read', { teamId: baseTeamId })).toBe(false)
    expect(lena.teamScope('finance.plan.read')).toEqual({ all: false, teamIds: [solar] })
    expect(lena.teamsWithModule('ip').map((t) => t.id)).toEqual([solar])

    // Base modules are not switched per team.
    expect(lena.can('core.task.read', { teamId: baseTeamId })).toBe(true)
    expect(lena.can('readiness.status.read', { teamId: baseTeamId })).toBe(true)
    expect(lena.teamsWithModule('readiness')).toHaveLength(2)
  })

  it('hides a module from founders whose teams do not have it – and never from the advisory team', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const meditrack = nord.teamIds.MediTrack!
    await as(advisor, (tx) => setTeamModule(tx, advisor, modules, meditrack, 'finance', false))
    try {
      const sophie = await contextFor(nord, 'team2')
      expect(sophie.isModuleEnabled('finance')).toBe(false)
      expect(sophie.enabledModules).not.toContain('finance')
      expect(sophie.canAccess('finance.plan.read')).toBe(false)
      expect(sophie.can('finance.plan.read', { teamId: meditrack })).toBe(false)
      expect(sophie.isModuleEnabled('canvas')).toBe(true)

      const fresh = await contextFor(nord, 'beratung')
      expect(fresh.isModuleEnabled('finance')).toBe(true)
      expect(fresh.can('finance.plan.read', { teamId: meditrack })).toBe(true)
      expect(fresh.actor.moduleTeamIds).toBeUndefined()
    } finally {
      await as(advisor, (tx) => setTeamModule(tx, advisor, modules, meditrack, 'finance', true))
    }
    expect((await contextFor(nord, 'team2')).isModuleEnabled('finance')).toBe(true)
  })

  it('follows the organization: a module switched off there stays off for every team', async () => {
    await owner.db
      .insert(organizationModule)
      .values({ organizationId: nord.orgId, moduleId: 'news', enabled: false })
    try {
      const lena = await contextFor(nord, 'team')
      expect(lena.isModuleEnabled('news')).toBe(false)
      expect(lena.actor.moduleTeamIds).not.toHaveProperty('news')

      const advisor = await contextFor(nord, 'beratung')
      const list = await as(advisor, (tx) =>
        listTeamModules(tx, advisor, modules, nord.teamIds.SolarSense!),
      )
      expect(list.map((entry) => entry.id)).not.toContain('news')
      await expect(
        as(advisor, (tx) =>
          setTeamModule(tx, advisor, modules, nord.teamIds.SolarSense!, 'news', true),
        ),
      ).rejects.toMatchObject({ code: 'module_off_in_organization', status: 409 })
    } finally {
      await owner.db
        .delete(organizationModule)
        .where(
          and(
            eq(organizationModule.organizationId, nord.orgId),
            eq(organizationModule.moduleId, 'news'),
          ),
        )
    }
  })
})

describe('switching modules for a team', () => {
  it('lists the switchable modules of a team with their state', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const list = await as(advisor, (tx) =>
      listTeamModules(tx, advisor, modules, nord.teamIds.AquaSense!),
    )
    expect(list.map((entry) => entry.id).sort()).toEqual(TEAM_MODULES)
    expect(list.every((entry) => !entry.enabled)).toBe(true)
    expect(list[0]).toHaveProperty('nameKey')
  })

  it('lets advisors and admins switch, records real changes only', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const aquasense = nord.teamIds.AquaSense!
    const on = await as(advisor, (tx) =>
      setTeamModule(tx, advisor, modules, aquasense, 'canvas', true),
    )
    expect(on).toMatchObject({ id: 'canvas', enabled: true })
    expect(await lastAudit(nord.orgId)).toMatchObject({
      action: 'core.team.module_enabled',
      actorId: advisor.user.id,
      entityType: 'team',
      entityId: aquasense,
      meta: { module: 'canvas' },
    })
    const before = (await lastAudit(nord.orgId))!.id
    // Switching on again changes nothing and writes no entry.
    await as(advisor, (tx) => setTeamModule(tx, advisor, modules, aquasense, 'canvas', true))
    expect((await lastAudit(nord.orgId))!.id).toBe(before)

    const admin = await contextFor(nord, 'admin')
    await as(admin, (tx) => setTeamModule(tx, admin, modules, aquasense, 'canvas', false))
    expect(await lastAudit(nord.orgId)).toMatchObject({
      action: 'core.team.module_disabled',
      actorId: admin.user.id,
      meta: { module: 'canvas' },
    })
    const found = await as(admin, (tx) => teamIdsWithModule(tx, 'canvas', [aquasense]))
    expect(found.size).toBe(0)
  })

  it('refuses founders, unknown modules and modules of the base', async () => {
    const lena = await contextFor(nord, 'team')
    const solar = nord.teamIds.SolarSense!
    await expect(
      as(lena, (tx) => setTeamModule(tx, lena, modules, solar, 'canvas', false)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(lena, (tx) => listTeamModules(tx, lena, modules, solar)),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const advisor = await contextFor(nord, 'beratung')
    await expect(
      as(advisor, (tx) => setTeamModule(tx, advisor, modules, solar, 'nonsense', true)),
    ).rejects.toMatchObject({ code: 'module_not_found', status: 404 })
    await expect(
      as(advisor, (tx) => setTeamModule(tx, advisor, modules, solar, 'readiness', false)),
    ).rejects.toMatchObject({ code: 'module_not_per_team', status: 409 })
  })

  it('answers 404 for a team of another organization', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const foreign = sued.teamIds.HafenLogik!
    const error = await as(advisor, (tx) =>
      setTeamModule(tx, advisor, modules, foreign, 'canvas', false),
    ).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(DomainError)
    expect(error).toMatchObject({ code: 'team_not_found', status: 404 })
    const still = await owner.db
      .select()
      .from(teamModule)
      .where(and(eq(teamModule.teamId, foreign), eq(teamModule.moduleId, 'canvas')))
    expect(still).toHaveLength(1)
  })

  it('switches a module for every team that is not archived, with one entry in the log', async () => {
    const admin = await contextFor(nord, 'admin')
    await owner.db.update(team).set({ status: 'archived' }).where(eq(team.id, baseTeamId))
    try {
      const off = await as(admin, (tx) => setModuleForAllTeams(tx, admin, modules, 'leads', false))
      // SolarSense, MediTrack, GreenLoop and LinguaBridge had it (seed).
      expect(off.changed).toBe(4)
      expect(await lastAudit(nord.orgId)).toMatchObject({
        action: 'core.team.module_disabled_all',
        entityType: 'module',
        entityId: 'leads',
        meta: { teams: 4 },
      })

      const on = await as(admin, (tx) => setModuleForAllTeams(tx, admin, modules, 'leads', true))
      expect(on.changed).toBe(5) // now AquaSense as well; the archived team is left out
      const withLeads = await as(admin, (tx) =>
        teamIdsWithModule(tx, 'leads', Object.values(nord.teamIds).concat(baseTeamId)),
      )
      expect(withLeads.has(nord.teamIds.AquaSense!)).toBe(true)
      expect(withLeads.has(baseTeamId)).toBe(false)
      // Nothing changed in the other organization.
      const foreign = await owner.db
        .select()
        .from(teamModule)
        .where(
          and(eq(teamModule.moduleId, 'leads'), eq(teamModule.teamId, sued.teamIds.HafenLogik!)),
        )
      expect(foreign).toHaveLength(1)
    } finally {
      await owner.db.update(team).set({ status: 'active' }).where(eq(team.id, baseTeamId))
      await owner.db
        .delete(teamModule)
        .where(
          and(eq(teamModule.teamId, nord.teamIds.AquaSense!), eq(teamModule.moduleId, 'leads')),
        )
    }
  })
})

describe('row level security on team_module', () => {
  it('shows and accepts only rows of the organization in context', async () => {
    const rows = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx.select().from(teamModule),
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.organizationId === nord.orgId)).toBe(true)
    await expect(
      withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
        tx.insert(teamModule).values({
          organizationId: sued.orgId,
          teamId: sued.teamIds.HafenLogik!,
          moduleId: 'rls-probe',
        }),
      ),
    ).rejects.toThrow()
  })
})
