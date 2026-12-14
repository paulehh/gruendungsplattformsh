import { and, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant, withUser } from '../../../core/server/db/client'
import {
  auditLog,
  invitation,
  membership,
  organization,
  platformOperator,
  teamPhase,
  user,
} from '../../../core/server/db/schema'
import {
  clearOrganizationSetup,
  registerOrganizationSetup,
  setupCoreDefaults,
} from '../../../core/server/services/organization-setup'
import { deleteAccountIfUnused } from '../../../core/server/services/person-removal'
import { isPlatformOperator } from '../../../core/server/services/platform-operators'
import { createUserWithPassword } from '../../../core/server/services/users'
import { DomainError } from '../../../core/shared/errors'
import { readinessModel } from '../../../readiness/server/db/schema'
import { setupDefaultModel } from '../../../readiness/server/services/model'
import { platformAuditLog } from '../../server/db/schema'
import { listPlatformAudit } from '../../server/services/audit'
import type { PlatformActor } from '../../server/services/organizations'
import {
  createOrganization,
  deleteOrganization,
  inviteOrganizationAdmin,
  listOrganizations,
  loadPlatformActor,
  renameOrganization,
} from '../../server/services/organizations'

/**
 * Platform operation (I8, ADR 0024) against a real PostgreSQL with the
 * runtime role. The test creates its own operator, organizations and people
 * (…@platform-test.example) and removes them afterwards.
 */
const app = connectAsApp()
const owner = connectAsOwner()

const run = Date.now().toString(36)
const mail = (name: string) => `${name}-${run}@platform-test.example`
const APP_URL = 'http://localhost:3400'

let operator: PlatformActor
let operatorId: string
let outsiderId: string
const createdOrganizations: string[] = []

beforeAll(async () => {
  clearOrganizationSetup()
  registerOrganizationSetup('core.defaults', setupCoreDefaults)
  registerOrganizationSetup('readiness.model', setupDefaultModel)
  operatorId = (
    await createUserWithPassword(owner.db, {
      email: mail('operator'),
      name: 'Test Operator',
      password: 'betrieb-test-2026',
    })
  ).id
  outsiderId = (
    await createUserWithPassword(owner.db, {
      email: mail('outsider'),
      name: 'Test Outsider',
      password: 'betrieb-test-2026',
    })
  ).id
  await owner.db.insert(platformOperator).values({ userId: operatorId })
  await owner.db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, operatorId))
  operator = (await loadPlatformActor(app.db, operatorId))!
})

afterAll(async () => {
  clearOrganizationSetup()
  if (createdOrganizations.length) {
    await owner.db.delete(organization).where(inArray(organization.id, createdOrganizations))
    await owner.db
      .delete(platformAuditLog)
      .where(inArray(platformAuditLog.targetOrganizationId, createdOrganizations))
  }
  await owner.db.delete(platformAuditLog).where(eq(platformAuditLog.actorId, operatorId))
  await owner.db.delete(user).where(sql`${user.email} like ${`%-${run}@platform-test.example`}`)
  await app.close()
  await owner.close()
})

describe('platform operators', () => {
  it('knows operators only inside their own transaction', async () => {
    expect(operator).toMatchObject({ id: operatorId, twoFactorEnabled: true, hasPassword: true })
    expect(await loadPlatformActor(app.db, outsiderId)).toBeNull()
    // Asked in the transaction of somebody else, the row is invisible (fail closed).
    expect(await withUser(app.db, outsiderId, (tx) => isPlatformOperator(tx, operatorId))).toBe(
      false,
    )
  })

  it('the runtime role cannot make anybody an operator', async () => {
    await expect(
      withUser(app.db, outsiderId, (tx) =>
        tx.insert(platformOperator).values({ userId: outsiderId }),
      ),
    ).rejects.toThrow()
    expect(await loadPlatformActor(app.db, outsiderId)).toBeNull()
  })

  it('lists all organizations with counts – for operators only', async () => {
    const list = await listOrganizations(app.db, operator)
    const nord = list.find((org) => org.slug === 'nordstadt')
    expect(nord).toMatchObject({ name: 'Gründungszentrum Nordstadt' })
    expect(nord!.members).toBeGreaterThan(0)
    expect(nord!.admins).toBeGreaterThan(0)
    expect(list.some((org) => org.slug === 'suedhafen')).toBe(true)

    const asOutsider = await withUser(app.db, outsiderId, (tx) =>
      tx.execute(sql`select * from app_platform_organizations()`),
    )
    expect(asOutsider.rows).toEqual([])
  })
})

describe('managing organizations', () => {
  let orgId: string

  it('creates an organization with starting data and an admin invitation', async () => {
    const created = await createOrganization(
      app.db,
      operator,
      {
        name: `Gründungslabor ${run}`,
        slug: `labor-${run}`,
        adminEmail: mail('first-admin'),
        defaultLocale: 'en',
      },
      { appUrl: APP_URL },
    )
    orgId = created.organization.id
    createdOrganizations.push(orgId)
    expect(created.organization).toMatchObject({ members: 0, openAdminInvitations: 1 })
    expect(created.invitation.link).toMatch(/^http:\/\/localhost:3400\/einladung\//)

    const [phases, models, invitations, audit] = await withTenant(
      app.db,
      { organizationId: orgId, userId: operatorId },
      async (tx) => [
        await tx.select().from(teamPhase),
        await tx.select().from(readinessModel),
        await tx.select().from(invitation),
        await tx.select().from(auditLog),
      ],
    )
    expect(phases.length).toBeGreaterThan(2)
    // Starting data in the organization's default language (M7).
    expect(phases.find((phase) => phase.position === 0)?.name).toBe('First contact')
    expect(models).toHaveLength(1)
    expect(models[0]?.name).toBe('Innovation readiness (default model)')
    expect(invitations).toHaveLength(1)
    // The first invitation speaks the organization's default language (M7).
    expect(invitations[0]).toMatchObject({
      role: 'admin',
      email: mail('first-admin'),
      locale: 'en',
    })
    expect(created.invitation.invitation.locale).toBe('en')
    expect(audit.map((entry) => entry.action).sort()).toEqual([
      'platform.admin.invited',
      'platform.organization.created',
    ])

    const listed = (await listOrganizations(app.db, operator)).find((org) => org.id === orgId)
    expect(listed).toMatchObject({ admins: 0, openAdminInvitations: 1, teams: 0 })
  })

  it('refuses a slug that is taken', async () => {
    await expect(
      createOrganization(
        app.db,
        operator,
        { name: 'Doppelt', slug: 'nordstadt', adminEmail: mail('other'), defaultLocale: 'de' },
        { appUrl: APP_URL },
      ),
    ).rejects.toMatchObject({ code: 'organization_slug_taken', status: 409 })
  })

  it('renames and invites another admin; unknown organizations are not found', async () => {
    await renameOrganization(app.db, operator, orgId, `Gründungslabor Neu ${run}`)
    const [row] = await owner.db.select().from(organization).where(eq(organization.id, orgId))
    expect(row!.name).toBe(`Gründungslabor Neu ${run}`)

    const invited = await inviteOrganizationAdmin(app.db, operator, orgId, mail('second-admin'), {
      appUrl: APP_URL,
    })
    expect(invited.organizationName).toBe(`Gründungslabor Neu ${run}`)

    const unknown = '00000000-0000-4000-8000-000000000000'
    await expect(renameOrganization(app.db, operator, unknown, 'X')).rejects.toBeInstanceOf(
      DomainError,
    )
    await expect(
      inviteOrganizationAdmin(app.db, operator, unknown, mail('x'), { appUrl: APP_URL }),
    ).rejects.toMatchObject({ code: 'platform_organization_not_found' })
  })

  it('deletes the organization with its data and accounts that belong nowhere else', async () => {
    const lonely = await createUserWithPassword(owner.db, {
      email: mail('lonely'),
      name: 'Nur hier',
      password: 'betrieb-test-2026',
    })
    const [nord] = await owner.db
      .select()
      .from(organization)
      .where(eq(organization.slug, 'nordstadt'))
    const twoHomes = await createUserWithPassword(owner.db, {
      email: mail('two-homes'),
      name: 'Auch in Nordstadt',
      password: 'betrieb-test-2026',
    })
    await owner.db.insert(membership).values([
      { organizationId: orgId, userId: lonely.id, role: 'admin' },
      { organizationId: orgId, userId: twoHomes.id, role: 'advisor' },
      { organizationId: nord!.id, userId: twoHomes.id, role: 'advisor' },
      { organizationId: orgId, userId: operatorId, role: 'admin' },
    ])

    await expect(deleteOrganization(app.db, operator, orgId, 'falsch')).rejects.toMatchObject({
      code: 'organization_name_mismatch',
    })

    const result = await deleteOrganization(app.db, operator, orgId, `Gründungslabor Neu ${run}`)
    expect(result).toEqual({ members: 3, accountsDeleted: 1 })
    expect(await owner.db.select().from(organization).where(eq(organization.id, orgId))).toEqual([])
    const people = await owner.db
      .select({ id: user.id })
      .from(user)
      .where(inArray(user.id, [lonely.id, twoHomes.id, operatorId]))
    // The operator keeps the account although no membership is left.
    expect(people.map((person) => person.id).sort()).toEqual([twoHomes.id, operatorId].sort())
    await owner.db
      .delete(membership)
      .where(and(eq(membership.userId, twoHomes.id), eq(membership.organizationId, nord!.id)))

    // The platform protocol keeps the event; the name of the organization is gone.
    const entries = await withUser(app.db, operatorId, (tx) => listPlatformAudit(tx))
    const deleted = entries.find(
      (entry) =>
        entry.action === 'platform.organization.deleted' && entry.targetOrganizationId === orgId,
    )
    expect(deleted).toMatchObject({ actorName: 'Test Operator', organizationName: null })
  })

  it('an operator account survives the removal from its last organization', async () => {
    expect(
      await withTenant(app.db, { organizationId: orgId, userId: outsiderId }, (tx) =>
        deleteAccountIfUnused(tx, operatorId, outsiderId),
      ),
    ).toBe(false)
  })
})
