import { and, desc, eq, isNull } from 'drizzle-orm'
import type { Database, Tx } from '../../../core/server/db/client'
import { withInvitationToken, withTenant } from '../../../core/server/db/client'
import {
  invitation,
  membership,
  organization,
  team,
  teamMember,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import {
  createToken,
  createUserWithPassword,
  findUserByEmail,
  hashToken,
  normalizeEmail,
} from '../../../core/server/services/users'
import { conflict, invalid, notFound } from '../../../core/shared/errors'
import type { Locale } from '../../../core/shared/locale'
import { resolveLocale } from '../../../core/shared/locale'
import { passwordSchema } from '../../../core/shared/schemas'
import { invitationExpiry, invitationState } from '../../shared/invitations'
import type {
  InvitationAcceptInput,
  InvitationCreateInput,
  InvitationDto,
  InvitationInfoDto,
} from '../../shared/schemas'
import { recordAudit } from '../../../core/server/services/audit'

type InvitationRow = typeof invitation.$inferSelect

export function toInvitationDto(
  row: InvitationRow,
  extra: { teamName: string | null; invitedByName: string | null },
  now: Date,
): InvitationDto {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    teamId: row.teamId,
    teamName: extra.teamName,
    state: invitationState(row, now),
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    invitedByName: extra.invitedByName,
    locale: resolveLocale(row.locale),
  }
}

export async function listInvitations(
  db: Tx,
  ctx: RequestContext,
  now: Date = new Date(),
): Promise<InvitationDto[]> {
  ctx.authorize('admin.invitation.manage')
  const rows = await db
    .select({ invitation, teamName: team.name, invitedByName: user.name })
    .from(invitation)
    .leftJoin(team, eq(team.id, invitation.teamId))
    .leftJoin(user, eq(user.id, invitation.invitedBy))
    .where(eq(invitation.organizationId, ctx.organization.id))
    .orderBy(desc(invitation.createdAt))
    .limit(200)
  return rows.map((row) => toInvitationDto(row.invitation, row, now))
}

export interface CreatedInvitation {
  invitation: InvitationDto
  /** The secret token – only ever leaves the server inside the link. */
  token: string
  link: string
}

/**
 * Stores a new invitation – the step shared by admins (`createInvitation`) and
 * platform operators inviting the first admin of an organization (I8). The
 * caller checks the rights, validates the team and writes the protocol.
 */
export async function insertInvitation(
  db: Tx,
  input: {
    organizationId: string
    email: string
    role: InvitationCreateInput['role']
    teamId: string | null
    invitedBy: string
    appUrl: string
    now: Date
    /** Language of the e-mail and the new account (M7); default: the organization's. */
    locale?: Locale
  },
): Promise<{ row: InvitationRow; token: string; link: string }> {
  const email = normalizeEmail(input.email)
  let locale = input.locale
  if (!locale) {
    const [org] = await db
      .select({ defaultLocale: organization.defaultLocale })
      .from(organization)
      .where(eq(organization.id, input.organizationId))
    locale = resolveLocale(org?.defaultLocale)
  }
  const existingUser = await findUserByEmail(db, email)
  if (existingUser) {
    const [member] = await db
      .select({ id: membership.id })
      .from(membership)
      .where(
        and(
          eq(membership.organizationId, input.organizationId),
          eq(membership.userId, existingUser.id),
          eq(membership.status, 'active'),
        ),
      )
    if (member) throw conflict('already_member')
  }

  // Inviting again replaces earlier open invitations: only the newest link works.
  await db
    .update(invitation)
    .set({ revokedAt: input.now })
    .where(
      and(
        eq(invitation.organizationId, input.organizationId),
        eq(invitation.email, email),
        isNull(invitation.acceptedAt),
        isNull(invitation.revokedAt),
      ),
    )

  const { token, hash } = createToken()
  const [row] = await db
    .insert(invitation)
    .values({
      organizationId: input.organizationId,
      email,
      role: input.role,
      teamId: input.teamId,
      tokenHash: hash,
      expiresAt: invitationExpiry(input.now),
      invitedBy: input.invitedBy,
      locale,
    })
    .returning()
  return { row: row!, token, link: `${input.appUrl.replace(/\/$/, '')}/einladung/${token}` }
}

/**
 * Creates an invitation and returns the link. Sending the e-mail is the
 * caller's job (after the transaction committed).
 */
export async function createInvitation(
  db: Tx,
  ctx: RequestContext,
  input: InvitationCreateInput,
  options: { appUrl: string; now?: Date },
): Promise<CreatedInvitation> {
  ctx.authorize('admin.invitation.manage')
  const organizationId = ctx.organization.id
  const now = options.now ?? new Date()

  let teamName: string | null = null
  if (input.teamId) {
    if (input.role !== 'founder') throw invalid('team_only_for_founders')
    // Load under RLS first: a team of another organization is "not found".
    const [found] = await db.select({ name: team.name }).from(team).where(eq(team.id, input.teamId))
    if (!found) throw notFound('team_not_found')
    teamName = found.name
  }

  const { row, token, link } = await insertInvitation(db, {
    organizationId,
    email: input.email,
    role: input.role,
    teamId: input.teamId ?? null,
    invitedBy: ctx.user.id,
    appUrl: options.appUrl,
    now,
    locale: input.locale ?? ctx.organization.defaultLocale,
  })

  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: 'admin.invitation.created',
    entityType: 'invitation',
    entityId: row.id,
    meta: { role: input.role, teamId: input.teamId },
  })

  return {
    invitation: toInvitationDto(row, { teamName, invitedByName: ctx.user.name }, now),
    token,
    link,
  }
}

/**
 * Sends an open or expired invitation again (I9): a new link, valid for
 * another seven days; the old link stops working. Revoked and accepted
 * invitations cannot be resent. Sending the e-mail is the caller's job.
 */
export async function resendInvitation(
  db: Tx,
  ctx: RequestContext,
  invitationId: string,
  options: { appUrl: string; now?: Date },
): Promise<CreatedInvitation> {
  ctx.authorize('admin.invitation.manage')
  const now = options.now ?? new Date()
  const [row] = await db
    .select()
    .from(invitation)
    .where(and(eq(invitation.id, invitationId), eq(invitation.organizationId, ctx.organization.id)))
    .for('update')
  if (!row) throw notFound('invitation_not_found')
  const state = invitationState(row, now)
  if (state === 'accepted') throw conflict('invitation_already_accepted')
  if (state === 'revoked') throw conflict('invitation_revoked')

  let teamName: string | null = null
  if (row.teamId) {
    const [found] = await db.select({ name: team.name }).from(team).where(eq(team.id, row.teamId))
    teamName = found?.name ?? null
  }

  const { token, hash } = createToken()
  const [updated] = await db
    .update(invitation)
    .set({ tokenHash: hash, expiresAt: invitationExpiry(now), invitedBy: ctx.user.id })
    .where(eq(invitation.id, row.id))
    .returning()
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'admin.invitation.resent',
    entityType: 'invitation',
    entityId: row.id,
    meta: { previousState: state },
  })
  return {
    invitation: toInvitationDto(updated!, { teamName, invitedByName: ctx.user.name }, now),
    token,
    link: `${options.appUrl.replace(/\/$/, '')}/einladung/${token}`,
  }
}

export async function revokeInvitation(
  db: Tx,
  ctx: RequestContext,
  invitationId: string,
  now: Date = new Date(),
): Promise<void> {
  ctx.authorize('admin.invitation.manage')
  const [row] = await db
    .select()
    .from(invitation)
    .where(and(eq(invitation.id, invitationId), eq(invitation.organizationId, ctx.organization.id)))
    .for('update')
  if (!row) throw notFound('invitation_not_found')
  if (row.acceptedAt) throw conflict('invitation_already_accepted')
  if (row.revokedAt) return

  await db.update(invitation).set({ revokedAt: now }).where(eq(invitation.id, row.id))
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'admin.invitation.revoked',
    entityType: 'invitation',
    entityId: row.id,
  })
}

// ---------------------------------------------------------------------------
// Public flow: the invited person is not signed in. The token is the only
// credential; unknown, expired, revoked and used tokens all look the same.
// ---------------------------------------------------------------------------

const invalidToken = () => notFound('invitation_invalid')

/** Finds the open invitation for a token, without any organization context. */
async function findOpenInvitation(db: Database, token: string, now: Date): Promise<InvitationRow> {
  // Tokens are 43 base64url characters; do not even hash obvious garbage.
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw invalidToken()
  const hash = hashToken(token)
  const [row] = await withInvitationToken(db, hash, (tx) =>
    tx.select().from(invitation).where(eq(invitation.tokenHash, hash)),
  )
  if (!row || invitationState(row, now) !== 'pending') throw invalidToken()
  return row
}

export async function getInvitationInfo(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<InvitationInfoDto> {
  const row = await findOpenInvitation(db, token, now)
  return withTenant(db, { organizationId: row.organizationId }, async (tx) => {
    const [org] = await tx
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, row.organizationId))
    if (!org) throw invalidToken()
    return {
      organizationName: org.name,
      email: row.email,
      role: row.role,
      userExists: Boolean(await findUserByEmail(tx, row.email)),
    }
  })
}

export interface AcceptedInvitation {
  email: string
  organizationId: string
  userId: string
  /** `false` when the invitation was attached to an existing account. */
  userCreated: boolean
}

/**
 * Accepts an invitation: creates the account if needed, the membership and –
 * for founders – the team membership. Single use; everything in one
 * transaction bound to the invitation's organization.
 */
export async function acceptInvitation(
  db: Database,
  token: string,
  input: InvitationAcceptInput,
  now: Date = new Date(),
): Promise<AcceptedInvitation> {
  const found = await findOpenInvitation(db, token, now)
  const organizationId = found.organizationId

  return withTenant(db, { organizationId }, async (tx) => {
    // Lock and re-check: two parallel requests must not both succeed.
    const [row] = await tx
      .select()
      .from(invitation)
      .where(eq(invitation.id, found.id))
      .for('update')
    if (!row || invitationState(row, now) !== 'pending') throw invalidToken()

    let account = await findUserByEmail(tx, row.email)
    const userCreated = !account
    if (!account) {
      const name = input.name.trim()
      if (!name) throw invalid('name_required')
      if (!passwordSchema.safeParse(input.password).success) throw invalid('password_too_short')
      account = await createUserWithPassword(tx, {
        email: row.email,
        name,
        password: input.password,
      })
      // A new account speaks the language of its invitation (M7) – stored only
      // when it differs from the organization's default, which it follows otherwise.
      const [org] = await tx
        .select({ defaultLocale: organization.defaultLocale })
        .from(organization)
        .where(eq(organization.id, organizationId))
      if (resolveLocale(row.locale) !== resolveLocale(org?.defaultLocale)) {
        await tx.update(user).set({ locale: row.locale }).where(eq(user.id, account.id))
      }
    }

    const [existing] = await tx
      .select({ id: membership.id, status: membership.status })
      .from(membership)
      .where(and(eq(membership.organizationId, organizationId), eq(membership.userId, account.id)))
    if (!existing) {
      await tx.insert(membership).values({ organizationId, userId: account.id, role: row.role })
    } else if (existing.status !== 'active') {
      await tx
        .update(membership)
        .set({ status: 'active', role: row.role })
        .where(eq(membership.id, existing.id))
    }

    if (row.teamId && row.role === 'founder') {
      await tx
        .insert(teamMember)
        .values({ organizationId, teamId: row.teamId, userId: account.id })
        .onConflictDoNothing()
    }

    await tx.update(invitation).set({ acceptedAt: now }).where(eq(invitation.id, row.id))
    await recordAudit(tx, {
      organizationId,
      actorId: account.id,
      action: 'admin.invitation.accepted',
      entityType: 'invitation',
      entityId: row.id,
      meta: { userCreated },
    })

    return { email: row.email, organizationId, userId: account.id, userCreated }
  })
}
