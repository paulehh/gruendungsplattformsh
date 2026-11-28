import { and, desc, eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withInvitationToken, withTenant } from '../../../core/server/db/client'
import {
  account,
  auditLog,
  invitation,
  membership,
  organization,
  organizationBranding,
  organizationModule,
  team,
  teamMember,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { createUserWithPassword, hashToken } from '../../../core/server/services/users'
import { defineModule } from '../../../core/shared/modules'
import type { Role } from '../../../core/shared/policy'
import { ForbiddenError } from '../../../core/shared/policy'
import { listAudit } from '../../server/services/audit'
import { getBranding, removeLogo, setLogo, updateBranding } from '../../server/services/branding'
import {
  acceptInvitation,
  createInvitation,
  getInvitationInfo,
  listInvitations,
  revokeInvitation,
} from '../../server/services/invitations'
import { listMembers, updateMember } from '../../server/services/members'
import { listModuleStates, setModuleEnabled } from '../../server/services/modules'

/**
 * Administration against a real PostgreSQL with the unprivileged runtime
 * role: who may manage members, the invitation life cycle across the
 * sign-in boundary, branding validation and module flags.
 *
 * The test creates its own users (…@admin-test.example) and removes them
 * again, so the seeded demo data stays as other test files expect it.
 */
const app = connectAsApp()
const owner = connectAsOwner()

const APP_URL = 'http://localhost:3400'
const PASSWORD = 'ein-langes-passwort'
const run = Date.now().toString(36)
const testMail = (name: string) => `${name}-${run}@admin-test.example`

interface Fixture {
  orgId: string
  orgName: string
  teamIds: Record<string, string>
  users: Record<string, { id: string; name: string; email: string }>
}
let nord: Fixture
let sued: Fixture
let originalBranding: typeof organizationBranding.$inferSelect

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
    orgName: org!.name,
    teamIds: Object.fromEntries(teams.map((t) => [t.name, t.id])),
    users: Object.fromEntries(members.map((m) => [m.email.split('@')[0]!, m])),
  }
}

async function contextOf(
  account: { id: string; name: string; email: string },
  organizationId: string,
  moduleList = modules,
): Promise<RequestContext> {
  const result = await buildContext(app.db, moduleList, account, organizationId)
  if (result === 'no_membership') throw new Error(`no membership for ${account.email}`)
  return result
}

const contextFor = (fixture: Fixture, key: string) => contextOf(fixture.users[key]!, fixture.orgId)

/** Creates a user with a membership directly (fixture, bypasses RLS). */
async function createMember(
  fixture: Fixture,
  name: string,
  role: Role,
  status: 'active' | 'deactivated' = 'active',
) {
  const created = await createUserWithPassword(owner.db, {
    email: testMail(name),
    name: `Test ${name}`,
    password: PASSWORD,
  })
  const [row] = await owner.db
    .insert(membership)
    .values({ organizationId: fixture.orgId, userId: created.id, role, status })
    .returning({ id: membership.id })
  return { ...created, membershipId: row!.id }
}

const tenant = <T>(ctx: RequestContext, fn: Parameters<typeof withTenant<T>>[2]) =>
  withTenant(app.db, ctx.scope, fn)

async function latestAudit(organizationId: string, action: string) {
  const [row] = await owner.db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.organizationId, organizationId), eq(auditLog.action, action)))
    .orderBy(desc(auditLog.createdAt))
    .limit(1)
  return row
}

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  const [branding] = await owner.db
    .select()
    .from(organizationBranding)
    .where(eq(organizationBranding.organizationId, nord.orgId))
  originalBranding = branding!
})

afterAll(async () => {
  // Leave the seeded data untouched for other test files.
  await owner.db.delete(invitation).where(like(invitation.email, '%@admin-test.example'))
  await owner.db.delete(user).where(like(user.email, '%@admin-test.example'))
  await owner.db.delete(organizationModule).where(eq(organizationModule.moduleId, 'demo'))
  await owner.db
    .update(organizationBranding)
    .set({
      primaryColor: originalBranding.primaryColor,
      logoKey: originalBranding.logoKey,
      logoMime: originalBranding.logoMime,
      imprint: originalBranding.imprint,
      privacyPolicy: originalBranding.privacyPolicy,
    })
    .where(eq(organizationBranding.organizationId, nord.orgId))
  await app.close()
  await owner.close()
})

describe('members', () => {
  it('lets only admins list and manage members', async () => {
    for (const key of ['beratung', 'team']) {
      const ctx = await contextFor(nord, key)
      await expect(tenant(ctx, (tx) => listMembers(tx, ctx))).rejects.toBeInstanceOf(ForbiddenError)
      await expect(
        tenant(ctx, (tx) => updateMember(tx, ctx, crypto.randomUUID(), { role: 'admin' })),
      ).rejects.toBeInstanceOf(ForbiddenError)
    }
  })

  it('lists exactly the members of the own organization', async () => {
    const admin = await contextFor(nord, 'admin')
    const members = await tenant(admin, (tx) => listMembers(tx, admin))
    const emails = members.map((m) => m.email)

    expect(emails).toContain('team@nordstadt.example')
    expect(emails.some((email) => email.endsWith('@suedhafen.example'))).toBe(false)
    expect(members.filter((m) => m.isSelf).map((m) => m.email)).toEqual(['admin@nordstadt.example'])
    expect(members.find((m) => m.email === 'team@nordstadt.example')).toMatchObject({
      role: 'founder',
      status: 'active',
      teams: [{ id: nord.teamIds.SolarSense, name: 'SolarSense' }],
    })
  })

  it('does not show the memberships an admin has in other organizations', async () => {
    // Row level security lets a user read their own memberships everywhere;
    // the member list must still be limited to the current organization.
    const dual = await createMember(nord, 'dual', 'admin')
    await owner.db
      .insert(membership)
      .values({ organizationId: sued.orgId, userId: dual.id, role: 'founder' })

    const ctx = await contextOf(dual, nord.orgId)
    const members = await tenant(ctx, (tx) => listMembers(tx, ctx))
    const own = members.filter((m) => m.userId === dual.id)
    expect(own).toHaveLength(1)
    expect(own[0]).toMatchObject({ role: 'admin', isSelf: true })

    // Remove again: later tests count the admins of nordstadt.
    await owner.db.delete(user).where(eq(user.id, dual.id))
  })

  it('changes role and status and writes audit entries with ids only', async () => {
    const admin = await contextFor(nord, 'admin')
    const member = await createMember(nord, 'rolle', 'founder')

    const changed = await tenant(admin, (tx) =>
      updateMember(tx, admin, member.membershipId, { role: 'advisor' }),
    )
    expect(changed).toMatchObject({ role: 'advisor', status: 'active' })
    const roleAudit = await latestAudit(nord.orgId, 'admin.member.role_changed')
    expect(roleAudit).toMatchObject({
      actorId: admin.user.id,
      entityType: 'membership',
      entityId: member.membershipId,
      meta: { userId: member.id, from: 'founder', to: 'advisor' },
    })
    expect(JSON.stringify(roleAudit!.meta)).not.toContain(member.email)

    await tenant(admin, (tx) =>
      updateMember(tx, admin, member.membershipId, { status: 'deactivated' }),
    )
    expect(await buildContext(app.db, modules, member)).toBe('no_membership')
    expect(await latestAudit(nord.orgId, 'admin.member.deactivated')).toMatchObject({
      entityId: member.membershipId,
    })

    await tenant(admin, (tx) => updateMember(tx, admin, member.membershipId, { status: 'active' }))
    expect((await contextOf(member, nord.orgId)).actor.role).toBe('advisor')
    expect(await latestAudit(nord.orgId, 'admin.member.reactivated')).toMatchObject({
      entityId: member.membershipId,
    })
  })

  it('refuses changes to the own membership', async () => {
    const admin = await contextFor(nord, 'admin')
    await expect(
      tenant(admin, (tx) => updateMember(tx, admin, admin.membershipId, { role: 'advisor' })),
    ).rejects.toMatchObject({ code: 'self_change' })
    await expect(
      tenant(admin, (tx) => updateMember(tx, admin, admin.membershipId, { status: 'deactivated' })),
    ).rejects.toMatchObject({ code: 'self_change' })
    // Sending the current values is a no-op, not an error.
    await expect(
      tenant(admin, (tx) =>
        updateMember(tx, admin, admin.membershipId, { role: 'admin', status: 'active' }),
      ),
    ).resolves.toMatchObject({ role: 'admin', status: 'active' })
  })

  it('never removes the last active admin, even with a stale session', async () => {
    // A second admin whose rights are withdrawn while their request context
    // (built earlier) still says "admin".
    const second = await createMember(sued, 'zweitadmin', 'admin')
    const stale = await contextOf(second, sued.orgId)
    await owner.db
      .update(membership)
      .set({ role: 'advisor' })
      .where(eq(membership.id, second.membershipId))

    const lastAdmin = await contextFor(sued, 'admin')
    await expect(
      tenant(stale, (tx) => updateMember(tx, stale, lastAdmin.membershipId, { role: 'advisor' })),
    ).rejects.toMatchObject({ code: 'last_admin' })
    await expect(
      tenant(stale, (tx) =>
        updateMember(tx, stale, lastAdmin.membershipId, { status: 'deactivated' }),
      ),
    ).rejects.toMatchObject({ code: 'last_admin' })

    // With another active admin around, demoting is fine.
    await owner.db
      .update(membership)
      .set({ role: 'admin' })
      .where(eq(membership.id, second.membershipId))
    await expect(
      tenant(lastAdmin, (tx) =>
        updateMember(tx, lastAdmin, second.membershipId, { role: 'advisor' }),
      ),
    ).resolves.toMatchObject({ role: 'advisor' })
  })

  it('cannot reach members of another organization', async () => {
    const admin = await contextFor(nord, 'admin')
    const foreign = await contextFor(sued, 'beratung')
    await expect(
      tenant(admin, (tx) => updateMember(tx, admin, foreign.membershipId, { role: 'founder' })),
    ).rejects.toMatchObject({ code: 'member_not_found' })
    const [untouched] = await owner.db
      .select()
      .from(membership)
      .where(eq(membership.id, foreign.membershipId))
    expect(untouched!.role).toBe('advisor')
  })
})

describe('invitations', () => {
  const invite = (
    ctx: RequestContext,
    input: { email: string; role: Role; teamId?: string | null },
  ) =>
    tenant(ctx, (tx) => createInvitation(tx, ctx, { teamId: null, ...input }, { appUrl: APP_URL }))

  it('lets only admins invite, list and revoke', async () => {
    for (const key of ['beratung', 'team']) {
      const ctx = await contextFor(nord, key)
      await expect(
        invite(ctx, { email: testMail('verboten'), role: 'founder' }),
      ).rejects.toBeInstanceOf(ForbiddenError)
      await expect(tenant(ctx, (tx) => listInvitations(tx, ctx))).rejects.toBeInstanceOf(
        ForbiddenError,
      )
      await expect(
        tenant(ctx, (tx) => revokeInvitation(tx, ctx, crypto.randomUUID())),
      ).rejects.toBeInstanceOf(ForbiddenError)
    }
  })

  it('runs the full life cycle for a new founder', async () => {
    const admin = await contextFor(nord, 'admin')
    const email = testMail('Neue.Gruenderin')
    const created = await invite(admin, {
      email,
      role: 'founder',
      teamId: nord.teamIds.SolarSense!,
    })

    // The link carries the token; the database only knows its hash.
    expect(created.link).toBe(`${APP_URL}/einladung/${created.token}`)
    expect(created.invitation).toMatchObject({
      email: email.toLowerCase(),
      state: 'pending',
      teamName: 'SolarSense',
    })
    const [stored] = await owner.db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id))
    expect(stored!.tokenHash).toBe(hashToken(created.token))
    expect(JSON.stringify(stored)).not.toContain(created.token)
    expect(await latestAudit(nord.orgId, 'admin.invitation.created')).toMatchObject({
      actorId: admin.user.id,
      entityId: created.invitation.id,
    })

    // Public lookup without any session.
    expect(await getInvitationInfo(app.db, created.token)).toEqual({
      organizationName: nord.orgName,
      email: email.toLowerCase(),
      role: 'founder',
      userExists: false,
    })

    // Visible to the own admins only.
    const ownList = await tenant(admin, (tx) => listInvitations(tx, admin))
    expect(ownList.find((item) => item.id === created.invitation.id)?.state).toBe('pending')
    const otherAdmin = await contextFor(sued, 'admin')
    const otherList = await tenant(otherAdmin, (tx) => listInvitations(tx, otherAdmin))
    expect(otherList.some((item) => item.id === created.invitation.id)).toBe(false)

    // Invalid input does not consume the invitation.
    await expect(
      acceptInvitation(app.db, created.token, { name: 'Neue Gründerin', password: 'zu-kurz' }),
    ).rejects.toMatchObject({ code: 'password_too_short' })
    await expect(
      acceptInvitation(app.db, created.token, { name: '  ', password: PASSWORD }),
    ).rejects.toMatchObject({
      code: 'name_required',
    })
    expect(
      await owner.db.select().from(user).where(eq(user.email, email.toLowerCase())),
    ).toHaveLength(0)

    const accepted = await acceptInvitation(app.db, created.token, {
      name: 'Neue Gründerin',
      password: PASSWORD,
    })
    expect(accepted).toMatchObject({
      email: email.toLowerCase(),
      organizationId: nord.orgId,
      userCreated: true,
    })

    const [newUser] = await owner.db.select().from(user).where(eq(user.id, accepted.userId))
    expect(newUser).toMatchObject({ name: 'Neue Gründerin', email: email.toLowerCase() })
    const memberships = await owner.db
      .select()
      .from(membership)
      .where(eq(membership.userId, accepted.userId))
    expect(memberships).toHaveLength(1)
    expect(memberships[0]).toMatchObject({
      organizationId: nord.orgId,
      role: 'founder',
      status: 'active',
    })
    const teams = await owner.db
      .select()
      .from(teamMember)
      .where(eq(teamMember.userId, accepted.userId))
    expect(teams.map((row) => row.teamId)).toEqual([nord.teamIds.SolarSense])

    // The new account works: right organization, right team, founder rights.
    const founder = await contextOf(newUser!, nord.orgId)
    expect(founder.actor).toMatchObject({ role: 'founder', teamIds: [nord.teamIds.SolarSense] })
    expect(await latestAudit(nord.orgId, 'admin.invitation.accepted')).toMatchObject({
      actorId: accepted.userId,
      entityId: created.invitation.id,
    })

    // Single use.
    await expect(
      acceptInvitation(app.db, created.token, { name: 'Nochmal', password: PASSWORD }),
    ).rejects.toMatchObject({ code: 'invitation_invalid', status: 404 })
    await expect(getInvitationInfo(app.db, created.token)).rejects.toMatchObject({
      code: 'invitation_invalid',
    })
    const after = await tenant(admin, (tx) => listInvitations(tx, admin))
    expect(after.find((item) => item.id === created.invitation.id)?.state).toBe('accepted')
    await expect(
      tenant(admin, (tx) => revokeInvitation(tx, admin, created.invitation.id)),
    ).rejects.toMatchObject({ code: 'invitation_already_accepted' })
  })

  it('reveals exactly one invitation per token and nothing without one', async () => {
    const nordAdmin = await contextFor(nord, 'admin')
    const suedAdmin = await contextFor(sued, 'admin')
    const a = await invite(nordAdmin, { email: testMail('token-a'), role: 'advisor' })
    const b = await invite(suedAdmin, { email: testMail('token-b'), role: 'advisor' })

    const viaA = await withInvitationToken(app.db, hashToken(a.token), (tx) =>
      tx.select().from(invitation),
    )
    expect(viaA.map((row) => row.id)).toEqual([a.invitation.id])
    const viaB = await withInvitationToken(app.db, hashToken(b.token), (tx) =>
      tx.select().from(invitation),
    )
    expect(viaB.map((row) => row.id)).toEqual([b.invitation.id])

    const viaUnknown = await withInvitationToken(app.db, hashToken('unbekannt'), (tx) =>
      tx.select().from(invitation),
    )
    expect(viaUnknown).toHaveLength(0)
    expect(await app.db.select().from(invitation)).toHaveLength(0)

    // The token grants read access to that row only – no writes, no other tables.
    const written = await withInvitationToken(app.db, hashToken(a.token), (tx) =>
      tx.update(invitation).set({ role: 'admin' }).returning(),
    )
    expect(written).toHaveLength(0)
    const others = await withInvitationToken(app.db, hashToken(a.token), (tx) =>
      tx.select().from(membership),
    )
    expect(others).toHaveLength(0)

    expect((await getInvitationInfo(app.db, b.token)).organizationName).toBe(sued.orgName)
  })

  it('treats expired, revoked and malformed tokens the same way', async () => {
    const admin = await contextFor(nord, 'admin')

    const expired = await invite(admin, { email: testMail('abgelaufen'), role: 'advisor' })
    await owner.db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(invitation.id, expired.invitation.id))

    const revoked = await invite(admin, { email: testMail('widerrufen'), role: 'advisor' })
    await tenant(admin, (tx) => revokeInvitation(tx, admin, revoked.invitation.id))
    expect(await latestAudit(nord.orgId, 'admin.invitation.revoked')).toMatchObject({
      entityId: revoked.invitation.id,
    })
    // Revoking twice is harmless.
    await expect(
      tenant(admin, (tx) => revokeInvitation(tx, admin, revoked.invitation.id)),
    ).resolves.toBeUndefined()

    const tampered = `${expired.token.slice(0, -1)}${expired.token.endsWith('A') ? 'B' : 'A'}`
    for (const token of [
      expired.token,
      revoked.token,
      tampered,
      '',
      'abc',
      'x'.repeat(500),
      "'; drop table x;--",
    ]) {
      await expect(getInvitationInfo(app.db, token)).rejects.toMatchObject({
        code: 'invitation_invalid',
        status: 404,
      })
      await expect(
        acceptInvitation(app.db, token, { name: 'Jemand', password: PASSWORD }),
      ).rejects.toMatchObject({
        code: 'invitation_invalid',
      })
    }
    const list = await tenant(admin, (tx) => listInvitations(tx, admin))
    expect(list.find((item) => item.id === expired.invitation.id)?.state).toBe('expired')
    expect(list.find((item) => item.id === revoked.invitation.id)?.state).toBe('revoked')
  })

  it('replaces an open invitation when the same person is invited again', async () => {
    const admin = await contextFor(nord, 'admin')
    const email = testMail('erneut')
    const first = await invite(admin, { email, role: 'founder' })
    const second = await invite(admin, { email, role: 'advisor' })

    await expect(getInvitationInfo(app.db, first.token)).rejects.toMatchObject({
      code: 'invitation_invalid',
    })
    expect((await getInvitationInfo(app.db, second.token)).role).toBe('advisor')
    const list = await tenant(admin, (tx) => listInvitations(tx, admin))
    expect(list.filter((item) => item.email === email && item.state === 'pending')).toHaveLength(1)
  })

  it('validates who can be invited and into which team', async () => {
    const admin = await contextFor(nord, 'admin')
    await expect(
      invite(admin, { email: 'TEAM@nordstadt.example', role: 'founder' }),
    ).rejects.toMatchObject({
      code: 'already_member',
    })
    await expect(
      invite(admin, {
        email: testMail('berater-team'),
        role: 'advisor',
        teamId: nord.teamIds.SolarSense!,
      }),
    ).rejects.toMatchObject({ code: 'team_only_for_founders' })
    // A team of another organization does not exist from here.
    await expect(
      invite(admin, {
        email: testMail('fremdes-team'),
        role: 'founder',
        teamId: sued.teamIds.HafenLogik!,
      }),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })

  it('attaches an existing account to a second organization without touching its password', async () => {
    const existing = await createMember(sued, 'bestand', 'founder')
    const [before] = await owner.db.select().from(account).where(eq(account.userId, existing.id))

    const admin = await contextFor(nord, 'admin')
    const created = await invite(admin, { email: existing.email, role: 'advisor' })
    expect((await getInvitationInfo(app.db, created.token)).userExists).toBe(true)

    // Name and password sent along are ignored for existing accounts.
    const accepted = await acceptInvitation(app.db, created.token, {
      name: 'Anderer Name',
      password: 'anderes-passwort',
    })
    expect(accepted).toMatchObject({ userId: existing.id, userCreated: false })

    const accounts = await owner.db.select().from(account).where(eq(account.userId, existing.id))
    expect(accounts).toHaveLength(1)
    expect(accounts[0]!.password).toBe(before!.password)
    const [unchanged] = await owner.db.select().from(user).where(eq(user.id, existing.id))
    expect(unchanged!.name).toBe(existing.name)

    expect((await contextOf(existing, nord.orgId)).actor.role).toBe('advisor')
    expect((await contextOf(existing, sued.orgId)).actor.role).toBe('founder')
  })

  it('reactivates a deactivated membership with the invited role', async () => {
    const former = await createMember(nord, 'ehemalig', 'founder', 'deactivated')
    const admin = await contextFor(nord, 'admin')
    const created = await invite(admin, { email: former.email, role: 'advisor' })
    await acceptInvitation(app.db, created.token, { name: '', password: '' })

    const rows = await owner.db.select().from(membership).where(eq(membership.userId, former.id))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: former.membershipId, role: 'advisor', status: 'active' })
  })
})

describe('branding', () => {
  const texts = { imprint: '## Impressum\n\nTest', privacyPolicy: '## Datenschutz\n\nTest' }

  it('is reserved for admins', async () => {
    for (const key of ['beratung', 'team']) {
      const ctx = await contextFor(nord, key)
      await expect(tenant(ctx, (tx) => getBranding(tx, ctx))).rejects.toBeInstanceOf(ForbiddenError)
      await expect(
        tenant(ctx, (tx) => updateBranding(tx, ctx, { primaryColor: '#000000', ...texts })),
      ).rejects.toBeInstanceOf(ForbiddenError)
      await expect(
        tenant(ctx, (tx) => setLogo(tx, ctx, { key: 'branding/x', mime: 'image/png' })),
      ).rejects.toBeInstanceOf(ForbiddenError)
    }
  })

  it('rejects malformed and low-contrast colors and keeps the stored value', async () => {
    const admin = await contextFor(nord, 'admin')
    await expect(
      tenant(admin, (tx) => updateBranding(tx, admin, { primaryColor: '#ffd400', ...texts })),
    ).rejects.toMatchObject({ code: 'low_contrast', status: 400 })
    await expect(
      tenant(admin, (tx) => updateBranding(tx, admin, { primaryColor: 'rot', ...texts })),
    ).rejects.toMatchObject({ code: 'invalid_color' })

    const [stored] = await owner.db
      .select()
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, nord.orgId))
    expect(stored!.primaryColor).toBe(originalBranding.primaryColor)
    expect(stored!.imprint).toBe(originalBranding.imprint)
  })

  it('saves a valid color and texts, bumps the version and leaves other organizations alone', async () => {
    const admin = await contextFor(nord, 'admin')
    const before = await tenant(admin, (tx) => getBranding(tx, admin))
    await new Promise((resolve) => setTimeout(resolve, 5))

    const saved = await tenant(admin, (tx) =>
      updateBranding(tx, admin, { primaryColor: '#7A1F5C', ...texts }),
    )
    expect(saved).toMatchObject({
      primaryColor: '#7a1f5c',
      imprint: texts.imprint,
      privacyPolicy: texts.privacyPolicy,
    })
    expect(Number(saved.version)).toBeGreaterThan(Number(before.version))

    const audit = await latestAudit(nord.orgId, 'admin.branding.updated')
    expect(audit!.meta).toEqual({ changed: ['primaryColor', 'imprint', 'privacyPolicy'] })
    expect(JSON.stringify(audit!.meta)).not.toContain('Impressum')

    // `null` returns to the platform default.
    const reset = await tenant(admin, (tx) =>
      updateBranding(tx, admin, { primaryColor: null, ...texts }),
    )
    expect(reset.primaryColor).toBeNull()

    const [other] = await owner.db
      .select()
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, sued.orgId))
    expect(other!.primaryColor).toBe('#0b6b5c')
  })

  it('tracks the logo file and returns the previous key for clean-up', async () => {
    const admin = await contextFor(nord, 'admin')
    const first = await tenant(admin, (tx) =>
      setLogo(tx, admin, { key: 'branding/logo-1', mime: 'image/png' }),
    )
    expect(first).toMatchObject({ previousKey: null, branding: { hasLogo: true } })

    const second = await tenant(admin, (tx) =>
      setLogo(tx, admin, { key: 'branding/logo-2', mime: 'image/webp' }),
    )
    expect(second.previousKey).toBe('branding/logo-1')
    const [stored] = await owner.db
      .select()
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, nord.orgId))
    expect(stored).toMatchObject({ logoKey: 'branding/logo-2', logoMime: 'image/webp' })

    const removed = await tenant(admin, (tx) => removeLogo(tx, admin))
    expect(removed).toMatchObject({ previousKey: 'branding/logo-2', branding: { hasLogo: false } })
    // Nothing to remove is not an error.
    expect((await tenant(admin, (tx) => removeLogo(tx, admin))).previousKey).toBeNull()
  })
})

describe('module flags', () => {
  const demo = defineModule({
    id: 'demo',
    nameKey: 'demo.module.name',
    descriptionKey: 'demo.module.description',
    status: 'planned',
    plannedSession: 9,
    toggleable: true,
    defaultEnabled: true,
    permissions: {},
  })
  const registry = [...modules, demo]

  it('is reserved for admins', async () => {
    const ctx = await contextFor(nord, 'beratung')
    await expect(tenant(ctx, (tx) => listModuleStates(tx, ctx, registry))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      tenant(ctx, (tx) => setModuleEnabled(tx, ctx, registry, 'demo', false)),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('switches toggleable modules per organization', async () => {
    const admin = await contextFor(nord, 'admin')
    const initial = await tenant(admin, (tx) => listModuleStates(tx, admin, registry))
    expect(initial.find((m) => m.id === 'core')).toMatchObject({ toggleable: false, enabled: true })
    expect(initial.find((m) => m.id === 'demo')).toMatchObject({
      toggleable: true,
      enabled: true,
      status: 'planned',
      plannedSession: 9,
    })

    await tenant(admin, (tx) => setModuleEnabled(tx, admin, registry, 'demo', false))
    const off = await tenant(admin, (tx) => listModuleStates(tx, admin, registry))
    expect(off.find((m) => m.id === 'demo')!.enabled).toBe(false)
    expect((await contextOf(nord.users.team!, nord.orgId, registry)).isModuleEnabled('demo')).toBe(
      false,
    )
    // The other organization keeps its own setting.
    expect((await contextOf(sued.users.team!, sued.orgId, registry)).isModuleEnabled('demo')).toBe(
      true,
    )
    expect(await latestAudit(nord.orgId, 'admin.module.disabled')).toMatchObject({
      entityType: 'module',
      entityId: 'demo',
    })

    await tenant(admin, (tx) => setModuleEnabled(tx, admin, registry, 'demo', true))
    expect((await contextOf(nord.users.team!, nord.orgId, registry)).isModuleEnabled('demo')).toBe(
      true,
    )
    const rows = await owner.db
      .select()
      .from(organizationModule)
      .where(
        and(
          eq(organizationModule.organizationId, nord.orgId),
          eq(organizationModule.moduleId, 'demo'),
        ),
      )
    expect(rows).toHaveLength(1)
  })

  it('refuses base modules and unknown modules', async () => {
    const admin = await contextFor(nord, 'admin')
    await expect(
      tenant(admin, (tx) => setModuleEnabled(tx, admin, registry, 'core', false)),
    ).rejects.toMatchObject({ code: 'module_not_toggleable', status: 409 })
    await expect(
      tenant(admin, (tx) => setModuleEnabled(tx, admin, registry, 'gibt-es-nicht', true)),
    ).rejects.toMatchObject({ code: 'module_not_found', status: 404 })
    expect((await contextFor(nord, 'team')).isModuleEnabled('core')).toBe(true)
  })
})

describe('audit log', () => {
  it('is reserved for admins', async () => {
    const ctx = await contextFor(nord, 'beratung')
    await expect(tenant(ctx, (tx) => listAudit(tx, ctx, 1))).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('shows the own organization only, newest first, in pages', async () => {
    const admin = await contextFor(nord, 'admin')
    const page = await tenant(admin, (tx) => listAudit(tx, admin, 1))
    const expected = await owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.organizationId, nord.orgId))

    expect(page.total).toBe(expected.length)
    expect(page.total).toBeGreaterThan(10)
    expect(page.items.length).toBe(Math.min(page.pageSize, page.total))
    const ownIds = new Set(expected.map((row) => row.id))
    expect(page.items.every((item) => ownIds.has(item.id))).toBe(true)
    const times = page.items.map((item) => item.createdAt)
    expect([...times].sort().reverse()).toEqual(times)
    expect(page.items.some((item) => item.actorName === admin.user.name)).toBe(true)

    const beyond = await tenant(admin, (tx) => listAudit(tx, admin, 500))
    expect(beyond.items).toHaveLength(0)
    expect(beyond.total).toBe(page.total)
  })
})
