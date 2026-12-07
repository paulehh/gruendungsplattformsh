import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import {
  auditLog,
  membership,
  organization,
  team,
  teamMember,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { getTeam } from '../../../core/server/services/teams'
import { DomainError } from '../../../core/shared/errors'
import { ForbiddenError } from '../../../core/shared/policy'
import {
  addTeamMember,
  listMemberCandidates,
  removeTeamMember,
  updateTeamMember,
} from '../../server/services/team-members'
import { teamMemberAddSchema, teamMemberUpdateSchema } from '../../shared/schemas'

/**
 * Team membership after the invitation: who may change it, which people
 * qualify, and that access follows the change immediately.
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

async function expectError(promise: Promise<unknown>, code: string, status: number) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(DomainError)
  expect(error).toMatchObject({ code, status })
}

const add = (input: { userId: string; position?: string | null }) =>
  teamMemberAddSchema.parse(input)

let advisor: RequestContext
let founder: RequestContext
let suedAdvisor: RequestContext
/** Team without members in the seed: the tests add and remove people here. */
let lingua: string
let tarek: { id: string; name: string }

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  suedAdvisor = await contextFor(sued, 'beratung')
  lingua = nord.teamIds.LinguaBridge!
  tarek = nord.users.tarek!
  // Start from the seed state even if an earlier run stopped half-way.
  await owner.db.delete(teamMember).where(eq(teamMember.teamId, lingua))
})

afterAll(async () => {
  await owner.db.delete(teamMember).where(eq(teamMember.teamId, lingua))
  await owner.db
    .update(membership)
    .set({ status: 'active' })
    .where(and(eq(membership.organizationId, nord.orgId), eq(membership.userId, tarek.id)))
  await owner.db
    .delete(auditLog)
    .where(
      and(
        eq(auditLog.organizationId, nord.orgId),
        inArray(auditLog.action, ['crm.team_member.added', 'crm.team_member.removed']),
      ),
    )
  await app.close()
  await owner.close()
})

describe('candidates', () => {
  it('lists the active founders of the organization who are not in the team yet', async () => {
    const candidates = await as(advisor, (tx) =>
      listMemberCandidates(tx, advisor, nord.teamIds.SolarSense!),
    )
    const emails = candidates.map((person) => person.email)
    // Other test files may add founders of their own; the seed ones must be right.
    expect(emails).toEqual(
      expect.arrayContaining(['jana@verbund.example', 'team2@nordstadt.example']),
    )
    // SolarSense already has team@ and tarek@; advisors and admins never qualify.
    for (const email of [
      'team@nordstadt.example',
      'tarek@nordstadt.example',
      'beratung@nordstadt.example',
      'admin@nordstadt.example',
    ]) {
      expect(emails).not.toContain(email)
    }
    // Jana also founds in Südhafen – only her teams of this organization show.
    expect(candidates.find((person) => person.email === 'jana@verbund.example')?.teams).toEqual([
      'GreenLoop',
    ])
  })

  it('names the teams a candidate already belongs to', async () => {
    const candidates = await as(advisor, (tx) => listMemberCandidates(tx, advisor, lingua))
    expect(candidates.find((person) => person.userId === tarek.id)?.teams).toEqual(['SolarSense'])
  })

  it('is only for the advisory team', async () => {
    await expect(as(founder, (tx) => listMemberCandidates(tx, founder, lingua))).rejects.toThrow(
      ForbiddenError,
    )
  })
})

describe('adding, changing and removing members', () => {
  it('adds a founder, who then sees the team right away', async () => {
    const before = await contextFor(nord, 'tarek')
    expect(before.actor.teamIds).not.toContain(lingua)

    const result = await as(advisor, (tx) =>
      addTeamMember(tx, advisor, lingua, add({ userId: tarek.id, position: '  Technik ' })),
    )
    expect(result).toEqual({ userId: tarek.id })

    const detail = await as(advisor, (tx) => getTeam(tx, advisor, lingua))
    expect(detail.members).toEqual([
      expect.objectContaining({ userId: tarek.id, position: 'Technik' }),
    ])

    const after = await contextFor(nord, 'tarek')
    expect(after.actor.teamIds).toContain(lingua)
    const seen = await as(after, (tx) => getTeam(tx, after, lingua))
    expect(seen.id).toBe(lingua)

    const [entry] = await owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.organizationId, nord.orgId), eq(auditLog.action, 'crm.team_member.added')),
      )
      .orderBy(desc(auditLog.createdAt))
      .limit(1)
    expect(entry).toMatchObject({
      actorId: advisor.user.id,
      entityType: 'team',
      entityId: lingua,
      meta: { userId: tarek.id },
    })
  })

  it('refuses to add the same person twice', async () => {
    await expectError(
      as(advisor, (tx) => addTeamMember(tx, advisor, lingua, add({ userId: tarek.id }))),
      'already_team_member',
      409,
    )
  })

  it('changes and clears the role in the team', async () => {
    const changed = await as(advisor, (tx) =>
      updateTeamMember(
        tx,
        advisor,
        lingua,
        tarek.id,
        teamMemberUpdateSchema.parse({ position: 'CTO' }),
      ),
    )
    expect(changed).toEqual({ userId: tarek.id, position: 'CTO' })
    const cleared = await as(advisor, (tx) =>
      updateTeamMember(
        tx,
        advisor,
        lingua,
        tarek.id,
        teamMemberUpdateSchema.parse({ position: '' }),
      ),
    )
    expect(cleared.position).toBeNull()
  })

  it('removes a member, who then loses access to the team', async () => {
    await as(advisor, (tx) => removeTeamMember(tx, advisor, lingua, tarek.id))

    const after = await contextFor(nord, 'tarek')
    expect(after.actor.teamIds).not.toContain(lingua)
    expect(after.actor.teamIds).toContain(nord.teamIds.SolarSense)
    await expect(as(after, (tx) => getTeam(tx, after, lingua))).rejects.toThrow(ForbiddenError)

    const rows = await owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(and(eq(auditLog.organizationId, nord.orgId), eq(auditLog.entityId, lingua)))
      .orderBy(asc(auditLog.createdAt))
    expect(rows.map((row) => row.action)).toContain('crm.team_member.removed')

    await expectError(
      as(advisor, (tx) => removeTeamMember(tx, advisor, lingua, tarek.id)),
      'team_member_not_found',
      404,
    )
  })
})

describe('who qualifies and who may change membership', () => {
  it('only takes active founders of the own organization', async () => {
    // An advisor of the organization …
    await expectError(
      as(advisor, (tx) =>
        addTeamMember(tx, advisor, lingua, add({ userId: nord.users.beratung!.id })),
      ),
      'founder_not_found',
      404,
    )
    // … a founder of another organization …
    await expectError(
      as(advisor, (tx) => addTeamMember(tx, advisor, lingua, add({ userId: sued.users.team!.id }))),
      'founder_not_found',
      404,
    )
    // … and a deactivated founder do not qualify.
    await owner.db
      .update(membership)
      .set({ status: 'deactivated' })
      .where(and(eq(membership.organizationId, nord.orgId), eq(membership.userId, tarek.id)))
    try {
      await expectError(
        as(advisor, (tx) => addTeamMember(tx, advisor, lingua, add({ userId: tarek.id }))),
        'founder_not_found',
        404,
      )
      const candidates = await as(advisor, (tx) => listMemberCandidates(tx, advisor, lingua))
      expect(candidates.map((person) => person.userId)).not.toContain(tarek.id)
    } finally {
      await owner.db
        .update(membership)
        .set({ status: 'active' })
        .where(and(eq(membership.organizationId, nord.orgId), eq(membership.userId, tarek.id)))
    }
  })

  it('forbids founders to change membership, even of their own team', async () => {
    const solarSense = nord.teamIds.SolarSense!
    await expect(
      as(founder, (tx) =>
        addTeamMember(tx, founder, solarSense, add({ userId: nord.users.team2!.id })),
      ),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(founder, (tx) => removeTeamMember(tx, founder, solarSense, tarek.id)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(founder, (tx) =>
        updateTeamMember(
          tx,
          founder,
          solarSense,
          tarek.id,
          teamMemberUpdateSchema.parse({ position: 'x' }),
        ),
      ),
    ).rejects.toThrow(ForbiddenError)
  })

  it('does not reveal teams of another organization', async () => {
    await expectError(
      as(suedAdvisor, (tx) => listMemberCandidates(tx, suedAdvisor, lingua)),
      'team_not_found',
      404,
    )
    await expectError(
      as(suedAdvisor, (tx) =>
        addTeamMember(tx, suedAdvisor, lingua, add({ userId: sued.users.team!.id })),
      ),
      'team_not_found',
      404,
    )
    await expectError(
      as(suedAdvisor, (tx) =>
        removeTeamMember(tx, suedAdvisor, nord.teamIds.SolarSense!, tarek.id),
      ),
      'team_not_found',
      404,
    )
  })
})
