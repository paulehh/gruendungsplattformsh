import { randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { CreatedInvitation } from '../../../admin/server/services/invitations'
import { insertInvitation, toInvitationDto } from '../../../admin/server/services/invitations'
import type { Database, Tx } from '../../../core/server/db/client'
import { withTenant, withUser } from '../../../core/server/db/client'
import { account, membership, organization, user } from '../../../core/server/db/schema'
import { recordAudit } from '../../../core/server/services/audit'
import { runOrganizationSetup } from '../../../core/server/services/organization-setup'
import { deleteAccountIfUnused } from '../../../core/server/services/person-removal'
import { isPlatformOperator } from '../../../core/server/services/platform-operators'
import { conflict, invalid, notFound } from '../../../core/shared/errors'
import type {
  OrganizationCreateInput,
  PlatformOrganizationDto,
  PlatformSessionDto,
} from '../../shared/schemas'
import { recordPlatformAudit } from './audit'

/**
 * Managing organizations as platform operator (I8, ADR 0024). Operators are
 * no members: each action enters the tenant context of exactly the one
 * organization it changes (`withTenant` with the operator as person) and
 * writes its audit log there as well as the platform protocol. Operators
 * never read the content of an organization – the list holds counts only.
 * Explicit imports only.
 */
export interface PlatformActor extends PlatformSessionDto {
  id: string
}

/** The operator behind a session – `null` for everybody else. */
export async function loadPlatformActor(
  db: Database,
  userId: string,
): Promise<PlatformActor | null> {
  return withUser(db, userId, async (tx) => {
    if (!(await isPlatformOperator(tx, userId))) return null
    const [person] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        twoFactorEnabled: user.twoFactorEnabled,
      })
      .from(user)
      .where(eq(user.id, userId))
    if (!person) return null
    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
    return { ...person, hasPassword: Boolean(credential) }
  })
}

interface OrganizationRow extends Record<string, unknown> {
  id: string
  slug: string
  name: string
  created_at: Date | string
  members: number
  admins: number
  teams: number
  open_admin_invitations: number
}

function toDto(row: OrganizationRow): PlatformOrganizationDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    createdAt: new Date(row.created_at).toISOString(),
    members: row.members,
    admins: row.admins,
    teams: row.teams,
    openAdminInvitations: row.open_admin_invitations,
  }
}

/** All organizations with counts, sorted by name. */
export async function listOrganizations(
  db: Database,
  actor: PlatformActor,
): Promise<PlatformOrganizationDto[]> {
  return withUser(db, actor.id, async (tx) => {
    const result = await tx.execute<OrganizationRow>(
      sql`select * from app_platform_organizations()`,
    )
    return result.rows.map(toDto)
  })
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    if ((current as { code?: unknown }).code === '23505') return true
    current = (current as { cause?: unknown }).cause
  }
  return false
}

/** The tenant transaction of one organization, with the operator as person. */
function inOrganization<T>(
  db: Database,
  actor: PlatformActor,
  organizationId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return withTenant(db, { organizationId, userId: actor.id }, fn)
}

async function inviteAdmin(
  tx: Tx,
  actor: PlatformActor,
  organizationId: string,
  email: string,
  options: { appUrl: string; now: Date },
): Promise<CreatedInvitation> {
  const invited = await insertInvitation(tx, {
    organizationId,
    email,
    role: 'admin',
    teamId: null,
    invitedBy: actor.id,
    appUrl: options.appUrl,
    now: options.now,
  })
  await recordAudit(tx, {
    organizationId,
    actorId: actor.id,
    action: 'platform.admin.invited',
    entityType: 'invitation',
    entityId: invited.row.id,
  })
  await recordPlatformAudit(tx, {
    actorId: actor.id,
    action: 'platform.admin.invited',
    targetOrganizationId: organizationId,
    meta: { invitationId: invited.row.id },
  })
  return {
    invitation: toInvitationDto(
      invited.row,
      { teamName: null, invitedByName: actor.name },
      options.now,
    ),
    token: invited.token,
    link: invited.link,
  }
}

/**
 * Creates an organization with the starting data of all modules and invites
 * its first admin. Sending the e-mail is the caller's job (after the commit).
 */
export async function createOrganization(
  db: Database,
  actor: PlatformActor,
  input: OrganizationCreateInput,
  options: { appUrl: string; now?: Date },
): Promise<{ organization: PlatformOrganizationDto; invitation: CreatedInvitation }> {
  const now = options.now ?? new Date()
  const organizationId = randomUUID()
  return inOrganization(db, actor, organizationId, async (tx) => {
    let created
    try {
      ;[created] = await tx
        .insert(organization)
        .values({
          id: organizationId,
          slug: input.slug,
          name: input.name,
          defaultLocale: input.defaultLocale,
        })
        .returning()
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('organization_slug_taken')
      throw error
    }
    const steps = await runOrganizationSetup(tx, organizationId)
    await recordAudit(tx, {
      organizationId,
      actorId: actor.id,
      action: 'platform.organization.created',
      entityType: 'organization',
      entityId: organizationId,
      meta: { steps },
    })
    await recordPlatformAudit(tx, {
      actorId: actor.id,
      action: 'platform.organization.created',
      targetOrganizationId: organizationId,
      meta: { steps },
    })
    const invitation = await inviteAdmin(tx, actor, organizationId, input.adminEmail, {
      appUrl: options.appUrl,
      now,
    })
    return {
      organization: {
        id: organizationId,
        slug: created!.slug,
        name: created!.name,
        createdAt: created!.createdAt.toISOString(),
        members: 0,
        admins: 0,
        teams: 0,
        openAdminInvitations: 1,
      },
      invitation,
    }
  })
}

export async function renameOrganization(
  db: Database,
  actor: PlatformActor,
  organizationId: string,
  name: string,
): Promise<void> {
  await inOrganization(db, actor, organizationId, async (tx) => {
    const [row] = await tx
      .update(organization)
      .set({ name })
      .where(eq(organization.id, organizationId))
      .returning({ id: organization.id })
    if (!row) throw notFound('platform_organization_not_found')
    await recordAudit(tx, {
      organizationId,
      actorId: actor.id,
      action: 'platform.organization.renamed',
      entityType: 'organization',
      entityId: organizationId,
    })
    await recordPlatformAudit(tx, {
      actorId: actor.id,
      action: 'platform.organization.renamed',
      targetOrganizationId: organizationId,
    })
  })
}

/**
 * Invites another admin, e.g. when the last one left (support case). The
 * operator does not become a member and cannot see the organization's data.
 */
export async function inviteOrganizationAdmin(
  db: Database,
  actor: PlatformActor,
  organizationId: string,
  email: string,
  options: { appUrl: string; now?: Date },
): Promise<{ organizationName: string; invitation: CreatedInvitation }> {
  return inOrganization(db, actor, organizationId, async (tx) => {
    const [org] = await tx
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, organizationId))
    if (!org) throw notFound('platform_organization_not_found')
    const invitation = await inviteAdmin(tx, actor, organizationId, email, {
      appUrl: options.appUrl,
      now: options.now ?? new Date(),
    })
    return { organizationName: org.name, invitation }
  })
}

/**
 * Deletes an organization with all its data: every table hangs on it with a
 * cascading foreign key. People who belong to no other organization lose
 * their account (like I9). Files are the caller's job after the commit
 * (`deleteOrganizationFiles`); the platform protocol keeps the event.
 */
export async function deleteOrganization(
  db: Database,
  actor: PlatformActor,
  organizationId: string,
  confirmName: string,
): Promise<{ members: number; accountsDeleted: number }> {
  return inOrganization(db, actor, organizationId, async (tx) => {
    const [org] = await tx
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, organizationId))
      .for('update')
    if (!org) throw notFound('platform_organization_not_found')
    if (org.name.trim() !== confirmName.trim()) throw invalid('organization_name_mismatch')

    const members = await tx
      .select({ userId: membership.userId })
      .from(membership)
      .where(eq(membership.organizationId, organizationId))
    await tx.delete(organization).where(eq(organization.id, organizationId))

    let accountsDeleted = 0
    for (const { userId } of members) {
      if (await deleteAccountIfUnused(tx, userId, actor.id)) accountsDeleted += 1
    }
    await recordPlatformAudit(tx, {
      actorId: actor.id,
      action: 'platform.organization.deleted',
      targetOrganizationId: organizationId,
      meta: { members: members.length, accountsDeleted },
    })
    return { members: members.length, accountsDeleted }
  })
}
