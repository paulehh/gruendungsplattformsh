import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant, withUser } from '../../server/db/client'
import { membership, organization, task, team, user } from '../../server/db/schema'
import type { RequestContext } from '../../server/services/context'
import { buildContext } from '../../server/services/context'
import { createTask, listTasks, updateTask } from '../../server/services/tasks'
import { getTeam, listTeams } from '../../server/services/teams'
import { ForbiddenError } from '../../shared/policy'

/**
 * Tenant isolation, verified against a real PostgreSQL with the unprivileged
 * runtime role: row level security (database) and the policy layer (code).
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
  const result = await buildContext(app.db, modules, fixture.users[key]!)
  if (result === 'no_membership') throw new Error(`no membership for ${key}`)
  return result
}

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('row level security (database)', () => {
  it('connects with a role that cannot bypass RLS', async () => {
    const result = await app.db.execute<{ rolsuper: boolean; rolbypassrls: boolean }>(
      sql`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
    )
    expect(result.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false })
  })

  it('shows no tenant data without an organization context', async () => {
    expect(await app.db.select().from(team)).toHaveLength(0)
    expect(await app.db.select().from(organization)).toHaveLength(0)
    expect(await app.db.select().from(task)).toHaveLength(0)
  })

  it('shows exactly the rows of the organization in context', async () => {
    const nordTeams = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx.select().from(team),
    )
    const suedTeams = await withTenant(app.db, { organizationId: sued.orgId }, (tx) =>
      tx.select().from(team),
    )
    expect(nordTeams.length).toBeGreaterThan(0)
    expect(suedTeams.length).toBeGreaterThan(0)
    expect(nordTeams.every((t) => t.organizationId === nord.orgId)).toBe(true)
    expect(suedTeams.every((t) => t.organizationId === sued.orgId)).toBe(true)

    const orgs = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx.select().from(organization),
    )
    expect(orgs.map((o) => o.id)).toEqual([nord.orgId])
  })

  it('cannot read another organization even when asking for its ids', async () => {
    const foreignTeamId = Object.values(sued.teamIds)[0]!
    const rows = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx.select().from(team).where(eq(team.id, foreignTeamId)),
    )
    expect(rows).toHaveLength(0)
  })

  it('rejects writes into another organization', async () => {
    await expect(
      withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
        tx.insert(task).values({ organizationId: sued.orgId, title: 'smuggled' }),
      ),
    ).rejects.toThrow()

    const updated = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx
        .update(team)
        .set({ name: 'hijacked' })
        .where(eq(team.organizationId, sued.orgId))
        .returning(),
    )
    expect(updated).toHaveLength(0)
  })

  it('does not leak the context to the next query on the same connection', async () => {
    await withTenant(app.db, { organizationId: nord.orgId }, (tx) => tx.select().from(team))
    expect(await app.db.select().from(team)).toHaveLength(0)
  })

  it('lets a user see only their own memberships before an organization is chosen', async () => {
    const founder = nord.users.team!
    const rows = await withUser(app.db, founder.id, (tx) => tx.select().from(membership))
    expect(rows).toHaveLength(1)
    expect(rows[0]!.userId).toBe(founder.id)
  })

  it('has RLS enabled on every table with organization_id', async () => {
    const result = await owner.db.execute<{ table_name: string }>(sql`
      select c.table_name
      from information_schema.columns c
      join pg_class t on t.relname = c.table_name and t.relnamespace = 'public'::regnamespace
      where c.table_schema = 'public' and c.column_name = 'organization_id' and not t.relrowsecurity
    `)
    expect(result.rows).toEqual([])
  })
})

describe('request context and policy (application)', () => {
  it('binds each demo user to their organization and role', async () => {
    const advisor = await contextFor(nord, 'beratung')
    expect(advisor.organization.id).toBe(nord.orgId)
    expect(advisor.actor.role).toBe('advisor')

    const founder = await contextFor(sued, 'team')
    expect(founder.organization.id).toBe(sued.orgId)
    expect(founder.actor.teamIds).toEqual([sued.teamIds.HafenLogik])
  })

  it('refuses users without an active membership', async () => {
    const [ghost] = await owner.db
      .insert(user)
      .values({ name: 'Ghost', email: `ghost-${Date.now()}@test.example` })
      .returning()
    expect(await buildContext(app.db, modules, ghost!)).toBe('no_membership')

    const founder = nord.users.team2!
    await owner.db
      .update(membership)
      .set({ status: 'deactivated' })
      .where(eq(membership.userId, founder.id))
    expect(await buildContext(app.db, modules, founder)).toBe('no_membership')
    await owner.db
      .update(membership)
      .set({ status: 'active' })
      .where(eq(membership.userId, founder.id))
  })

  it('advisors see all teams of their organization, founders only their own', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const founder = await contextFor(nord, 'team')

    const all = await withTenant(app.db, advisor.scope, (tx) => listTeams(tx, advisor))
    const own = await withTenant(app.db, founder.scope, (tx) => listTeams(tx, founder))
    expect(all.length).toBe(Object.keys(nord.teamIds).length)
    expect(own.map((t) => t.name)).toEqual(['SolarSense'])
  })

  it('distinguishes "not yours" (403) from "does not exist for you" (404)', async () => {
    const founder = await contextFor(nord, 'team')
    await expect(
      withTenant(app.db, founder.scope, (tx) => getTeam(tx, founder, nord.teamIds.MediTrack!)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    // A team of another organization is invisible – even its existence.
    await expect(
      withTenant(app.db, founder.scope, (tx) => getTeam(tx, founder, sued.teamIds.HafenLogik!)),
    ).rejects.toMatchObject({ code: 'team_not_found' })

    const advisor = await contextFor(nord, 'beratung')
    await expect(
      withTenant(app.db, advisor.scope, (tx) => getTeam(tx, advisor, sued.teamIds.HafenLogik!)),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })
})

describe('tasks: founders versus advisory team', () => {
  it('hides internal tasks from founders', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const founder = await contextFor(nord, 'team')
    const seenByAdvisor = await withTenant(app.db, advisor.scope, (tx) => listTasks(tx, advisor))
    const seenByFounder = await withTenant(app.db, founder.scope, (tx) => listTasks(tx, founder))

    expect(seenByAdvisor.some((t) => t.audience === 'advisors')).toBe(true)
    expect(seenByFounder.length).toBeGreaterThan(0)
    expect(seenByFounder.every((t) => t.audience === 'team' && t.teamName === 'SolarSense')).toBe(
      true,
    )
  })

  it('lets founders create tasks only for their own team and never internal ones', async () => {
    const founder = await contextFor(nord, 'team')
    const base = {
      title: 'Test',
      description: '',
      kind: 'milestone',
      audience: 'advisors',
      dueDate: null,
    } as const

    const created = await withTenant(app.db, founder.scope, (tx) =>
      createTask(tx, founder, { ...base, teamId: nord.teamIds.SolarSense! }),
    )
    expect(created).toMatchObject({ audience: 'team', kind: 'task' })

    await expect(
      withTenant(app.db, founder.scope, (tx) =>
        createTask(tx, founder, { ...base, teamId: nord.teamIds.MediTrack! }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      withTenant(app.db, founder.scope, (tx) => createTask(tx, founder, { ...base, teamId: null })),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      withTenant(app.db, founder.scope, (tx) =>
        createTask(tx, founder, { ...base, teamId: sued.teamIds.HafenLogik! }),
      ),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })

  it('lets founders report status but not rewrite tasks set by the advisory team', async () => {
    const advisor = await contextFor(nord, 'beratung')
    const founder = await contextFor(nord, 'team')
    const assigned = await withTenant(app.db, advisor.scope, (tx) =>
      createTask(tx, advisor, {
        teamId: nord.teamIds.SolarSense!,
        title: 'Vom Beratungsteam',
        description: '',
        kind: 'task',
        audience: 'team',
        dueDate: null,
      }),
    )
    const updated = await withTenant(app.db, founder.scope, (tx) =>
      updateTask(tx, founder, assigned.id, { status: 'done', title: 'umbenannt' }),
    )
    expect(updated.status).toBe('done')
    expect(updated.title).toBe('Vom Beratungsteam')
    expect(updated.completedAt).not.toBeNull()
  })
})
