import { randomUUID } from 'node:crypto'
import { and, desc, eq, inArray, like, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { aiConversation } from '../../../assistant/server/db/schema'
import { withInvitationToken, withTenant } from '../../../core/server/db/client'
import {
  account,
  auditLog,
  invitation,
  membership,
  organization,
  session,
  task,
  team,
  teamMember,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { personReferences } from '../../../core/server/services/person-removal'
import { createUserWithPassword, hashToken } from '../../../core/server/services/users'
import { DomainError } from '../../../core/shared/errors'
import type { Role } from '../../../core/shared/policy'
import { ForbiddenError } from '../../../core/shared/policy'
import { crmCalendarFeed, crmNote } from '../../../crm/server/db/schema'
import {
  createInvitation,
  resendInvitation,
  revokeInvitation,
} from '../../server/services/invitations'
import { removeMember, updateMember } from '../../server/services/members'

/**
 * Removing people for good and resending invitations (I9, ADR 0023) against
 * a real PostgreSQL with the runtime role. The test creates its own people
 * (…@removal-test.example) and cleans up after itself.
 */
const app = connectAsApp()
const owner = connectAsOwner()

const run = Date.now().toString(36)
const mail = (name: string) => `${name}-${run}@removal-test.example`

let nordId: string
let suedId: string
let solarSenseId: string
let hafenLogikId: string
let admin: RequestContext
let advisor: RequestContext
let suedAdmin: RequestContext

async function contextFor(email: string, organizationId: string): Promise<RequestContext> {
  const [row] = await owner.db.select().from(user).where(eq(user.email, email))
  const ctx = await buildContext(app.db, modules, row!, organizationId)
  if (ctx === 'no_membership') throw new Error(`no membership for ${email}`)
  return ctx
}

const as = <T>(ctx: RequestContext, fn: Parameters<typeof withTenant<T>>[2]) =>
  withTenant(app.db, ctx.scope, fn)

async function membershipOf(userId: string, organizationId: string) {
  const [row] = await owner.db
    .select()
    .from(membership)
    .where(and(eq(membership.userId, userId), eq(membership.organizationId, organizationId)))
  return row
}

/** A person with a membership, a team, a note, a task, a calendar feed and an AI conversation. */
async function personWithHistory(
  name: string,
  memberships: Array<{ organizationId: string; teamId: string; role: Role }>,
) {
  const created = await createUserWithPassword(owner.db, {
    email: mail(name),
    name: `Test ${name}`,
    password: 'ein-langes-passwort',
  })
  for (const entry of memberships) {
    await owner.db
      .insert(membership)
      .values({ organizationId: entry.organizationId, userId: created.id, role: entry.role })
    await owner.db.insert(teamMember).values({
      organizationId: entry.organizationId,
      teamId: entry.teamId,
      userId: created.id,
      position: 'Test',
    })
    await owner.db.insert(crmNote).values({
      organizationId: entry.organizationId,
      teamId: entry.teamId,
      authorId: created.id,
      body: `Notiz von ${name}`,
    })
    await owner.db.insert(task).values({
      organizationId: entry.organizationId,
      teamId: entry.teamId,
      title: `Aufgabe von ${name}`,
      createdBy: created.id,
      assigneeId: created.id,
    })
    await owner.db.insert(crmCalendarFeed).values({
      organizationId: entry.organizationId,
      userId: created.id,
      tokenHash: hashToken(randomUUID()),
    })
    await owner.db.insert(aiConversation).values({
      organizationId: entry.organizationId,
      userId: created.id,
      title: `Gespräch von ${name}`,
    })
  }
  await owner.db.insert(session).values({
    userId: created.id,
    token: randomUUID(),
    expiresAt: new Date(Date.now() + 86_400_000),
  })
  return created
}

beforeAll(async () => {
  const orgs = await owner.db.select().from(organization)
  nordId = orgs.find((org) => org.slug === 'nordstadt')!.id
  suedId = orgs.find((org) => org.slug === 'suedhafen')!.id
  const teams = await owner.db.select().from(team)
  solarSenseId = teams.find((row) => row.name === 'SolarSense')!.id
  hafenLogikId = teams.find((row) => row.name === 'HafenLogik')!.id
  admin = await contextFor('admin@nordstadt.example', nordId)
  advisor = await contextFor('beratung@nordstadt.example', nordId)
  suedAdmin = await contextFor('admin@suedhafen.example', suedId)
})

afterAll(async () => {
  const people = await owner.db
    .select({ id: user.id })
    .from(user)
    .where(like(user.email, '%@removal-test.example'))
  const ids = people.map((person) => person.id)
  if (ids.length) {
    await owner.db.delete(crmNote).where(inArray(crmNote.authorId, ids))
    await owner.db.delete(task).where(inArray(task.createdBy, ids))
    await owner.db.delete(user).where(inArray(user.id, ids))
  }
  await owner.db.delete(crmNote).where(like(crmNote.body, 'Notiz von %'))
  await owner.db.delete(task).where(like(task.title, 'Aufgabe von %'))
  await owner.db.delete(invitation).where(like(invitation.email, '%@removal-test.example'))
  await app.close()
  await owner.close()
})

describe('person references', () => {
  it('every table that names a person belongs to an organization – except global tables', async () => {
    const refs = await personReferences(app.db)
    expect(refs.length).toBeGreaterThan(30)
    expect(
      refs
        .filter((ref) => !ref.hasOrganization)
        .map((ref) => ref.table)
        .sort(),
    ).toEqual(['account', 'platform_audit_log', 'platform_operator', 'session', 'two_factor'])
    expect(refs.find((ref) => ref.table === 'crm_note')).toMatchObject({
      column: 'author_id',
      onDelete: 'set_null',
    })
    expect(refs.find((ref) => ref.table === 'team_member')?.onDelete).toBe('cascade')
  })
})

describe('removing a member (I9)', () => {
  it('only admins of the same organization remove people, never themselves', async () => {
    const person = await personWithHistory('guard', [
      { organizationId: nordId, teamId: solarSenseId, role: 'founder' },
    ])
    const target = await membershipOf(person.id, nordId)
    await expect(as(advisor, (tx) => removeMember(tx, advisor, target!.id))).rejects.toThrow(
      ForbiddenError,
    )
    await expect(
      as(suedAdmin, (tx) => removeMember(tx, suedAdmin, target!.id)),
    ).rejects.toMatchObject({ code: 'member_not_found', status: 404 })
    const own = await membershipOf(admin.user.id, nordId)
    await expect(as(admin, (tx) => removeMember(tx, admin, own!.id))).rejects.toMatchObject({
      code: 'self_change',
    })
    expect(await membershipOf(person.id, nordId)).toBeDefined()
  })

  it('deletes the own rows, anonymizes the rest and the account of a person without other organizations', async () => {
    const person = await personWithHistory('single', [
      { organizationId: nordId, teamId: solarSenseId, role: 'founder' },
    ])
    // An open invitation to the same address must stop working.
    await owner.db.insert(invitation).values({
      organizationId: nordId,
      email: mail('single'),
      role: 'founder',
      tokenHash: hashToken(`token-single-${run}`),
      expiresAt: new Date(Date.now() + 86_400_000),
    })
    const target = await membershipOf(person.id, nordId)

    const result = await as(admin, (tx) => removeMember(tx, admin, target!.id))
    expect(result.accountDeleted).toBe(true)
    // membership, team membership, calendar feed, conversation
    expect(result.deleted).toBe(4)
    // note author, task creator and assignee
    expect(result.anonymized).toBe(3)

    expect(await owner.db.select().from(user).where(eq(user.id, person.id))).toEqual([])
    expect(await owner.db.select().from(account).where(eq(account.userId, person.id))).toEqual([])
    expect(await owner.db.select().from(session).where(eq(session.userId, person.id))).toEqual([])
    const [note] = await owner.db.select().from(crmNote).where(eq(crmNote.body, 'Notiz von single'))
    expect(note).toMatchObject({ authorId: null })
    const [kept] = await owner.db.select().from(task).where(eq(task.title, 'Aufgabe von single'))
    expect(kept).toMatchObject({ createdBy: null, assigneeId: null })
    expect(
      await owner.db
        .select()
        .from(aiConversation)
        .where(eq(aiConversation.title, 'Gespräch von single')),
    ).toEqual([])
    const [revoked] = await owner.db
      .select()
      .from(invitation)
      .where(eq(invitation.email, mail('single')))
    expect(revoked!.revokedAt).not.toBeNull()

    const [entry] = await owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.organizationId, nordId), eq(auditLog.action, 'admin.member.removed')))
      .orderBy(desc(auditLog.createdAt))
      .limit(1)
    expect(entry).toMatchObject({ actorId: admin.user.id, entityId: target!.id })
    expect(entry!.meta).toMatchObject({ userId: person.id, accountDeleted: true })
    expect(JSON.stringify(entry!.meta)).not.toContain('single')
  })

  it('keeps the account and everything in other organizations of a person in two organizations', async () => {
    const person = await personWithHistory('double', [
      { organizationId: nordId, teamId: solarSenseId, role: 'founder' },
      { organizationId: suedId, teamId: hafenLogikId, role: 'founder' },
    ])
    const target = await membershipOf(person.id, nordId)
    const { result, actingAs } = await as(admin, async (tx) => {
      const removed = await removeMember(tx, admin, target!.id)
      // Checking other memberships acts as the removed person for a moment –
      // afterwards the transaction acts as the admin again.
      const setting = await tx.execute<{ id: string }>(
        sql`select current_setting('app.user_id', true) as id`,
      )
      return { result: removed, actingAs: setting.rows[0]!.id }
    })
    expect(result).toEqual({ deleted: 4, anonymized: 3, accountDeleted: false })
    expect(actingAs).toBe(admin.user.id)

    expect(await owner.db.select().from(user).where(eq(user.id, person.id))).toHaveLength(1)
    expect(await membershipOf(person.id, nordId)).toBeUndefined()
    expect(await membershipOf(person.id, suedId)).toMatchObject({ status: 'active' })
    // Südhafen is untouched.
    const southern = await owner.db
      .select()
      .from(crmNote)
      .where(and(eq(crmNote.organizationId, suedId), eq(crmNote.authorId, person.id)))
    expect(southern).toHaveLength(1)
    const southernTeams = await owner.db
      .select()
      .from(teamMember)
      .where(and(eq(teamMember.organizationId, suedId), eq(teamMember.userId, person.id)))
    expect(southernTeams).toHaveLength(1)
    // Still signed in – the person keeps working in Südhafen.
    expect(await owner.db.select().from(session).where(eq(session.userId, person.id))).toHaveLength(
      1,
    )
  })
})

describe('deactivation ends sessions (I9)', () => {
  it('signs out a person without another active membership, but not someone still active elsewhere', async () => {
    const single = await personWithHistory('deact1', [
      { organizationId: nordId, teamId: solarSenseId, role: 'founder' },
    ])
    const double = await personWithHistory('deact2', [
      { organizationId: nordId, teamId: solarSenseId, role: 'founder' },
      { organizationId: suedId, teamId: hafenLogikId, role: 'founder' },
    ])
    for (const person of [single, double]) {
      const target = await membershipOf(person.id, nordId)
      await as(admin, (tx) => updateMember(tx, admin, target!.id, { status: 'deactivated' }))
    }
    expect(await owner.db.select().from(session).where(eq(session.userId, single.id))).toEqual([])
    expect(await owner.db.select().from(session).where(eq(session.userId, double.id))).toHaveLength(
      1,
    )
  })
})

describe('resending invitations (I9)', () => {
  it('replaces the link, extends the validity and records it', async () => {
    const created = await as(admin, (tx) =>
      createInvitation(
        tx,
        admin,
        { email: mail('resend'), role: 'advisor', teamId: null },
        { appUrl: 'http://localhost:3400', now: new Date(Date.now() - 8 * 86_400_000) },
      ),
    )
    const resent = await as(admin, (tx) =>
      resendInvitation(tx, admin, created.invitation.id, { appUrl: 'http://localhost:3400' }),
    )
    expect(resent.token).not.toBe(created.token)
    expect(resent.invitation.state).toBe('pending')
    expect(new Date(resent.invitation.expiresAt).getTime()).toBeGreaterThan(Date.now())

    const byOld = await withInvitationToken(app.db, hashToken(created.token), (tx) =>
      tx
        .select()
        .from(invitation)
        .where(eq(invitation.tokenHash, hashToken(created.token))),
    )
    expect(byOld).toEqual([])
    const [entry] = await owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entityId, created.invitation.id),
          eq(auditLog.action, 'admin.invitation.resent'),
        ),
      )
    expect(entry!.meta).toMatchObject({ previousState: 'expired' })
  })

  it('refuses revoked invitations, foreign organizations and non-admins', async () => {
    const created = await as(admin, (tx) =>
      createInvitation(
        tx,
        admin,
        { email: mail('revoked'), role: 'advisor', teamId: null },
        { appUrl: 'http://localhost:3400' },
      ),
    )
    const id = created.invitation.id
    await expect(
      as(suedAdmin, (tx) => resendInvitation(tx, suedAdmin, id, { appUrl: 'x' })),
    ).rejects.toMatchObject({ code: 'invitation_not_found' })
    await expect(
      as(advisor, (tx) => resendInvitation(tx, advisor, id, { appUrl: 'x' })),
    ).rejects.toThrow(ForbiddenError)
    await as(admin, (tx) => revokeInvitation(tx, admin, id))
    const error = await as(admin, (tx) => resendInvitation(tx, admin, id, { appUrl: 'x' })).catch(
      (caught: unknown) => caught,
    )
    expect(error).toBeInstanceOf(DomainError)
    expect(error).toMatchObject({ code: 'invitation_revoked', status: 409 })
  })
})
