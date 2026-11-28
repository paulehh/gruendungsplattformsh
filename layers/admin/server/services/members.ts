import { and, asc, eq, inArray } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { membership, team, teamMember, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, notFound } from '../../../core/shared/errors'
import type { MemberDto, MemberUpdateInput } from '../../shared/schemas'
import { recordAudit } from '../../../core/server/services/audit'

/**
 * Members of the caller's organization. The organization filter is explicit
 * on purpose: row level security also lets a user read their own memberships
 * in other organizations, and those must never show up here.
 */
export async function listMembers(db: Tx, ctx: RequestContext): Promise<MemberDto[]> {
  ctx.authorize('admin.member.read')
  const organizationId = ctx.organization.id

  const rows = await db
    .select({
      id: membership.id,
      userId: membership.userId,
      name: user.name,
      email: user.email,
      role: membership.role,
      status: membership.status,
      joinedAt: membership.createdAt,
    })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, organizationId))
    .orderBy(asc(user.name))

  const userIds = rows.map((row) => row.userId)
  const teamRows = userIds.length
    ? await db
        .select({ userId: teamMember.userId, id: team.id, name: team.name })
        .from(teamMember)
        .innerJoin(team, eq(team.id, teamMember.teamId))
        .where(
          and(eq(teamMember.organizationId, organizationId), inArray(teamMember.userId, userIds)),
        )
        .orderBy(asc(team.name))
    : []
  const teamsByUser = new Map<string, Array<{ id: string; name: string }>>()
  for (const row of teamRows) {
    const list = teamsByUser.get(row.userId) ?? []
    list.push({ id: row.id, name: row.name })
    teamsByUser.set(row.userId, list)
  }

  return rows.map((row) => ({
    ...row,
    joinedAt: row.joinedAt.toISOString(),
    teams: teamsByUser.get(row.userId) ?? [],
    isSelf: row.userId === ctx.user.id,
  }))
}

/**
 * Changes role and/or status of a member.
 *
 * Guards:
 * - nobody changes their own role or deactivates themselves,
 * - the last active admin can be neither demoted nor deactivated. The admin
 *   rows are locked so two admins cannot demote each other at the same time.
 */
export async function updateMember(
  db: Tx,
  ctx: RequestContext,
  membershipId: string,
  input: MemberUpdateInput,
): Promise<{ id: string; role: MemberDto['role']; status: MemberDto['status'] }> {
  ctx.authorize('admin.member.manage')
  const organizationId = ctx.organization.id

  const [target] = await db
    .select({
      id: membership.id,
      userId: membership.userId,
      role: membership.role,
      status: membership.status,
    })
    .from(membership)
    .where(and(eq(membership.id, membershipId), eq(membership.organizationId, organizationId)))
    .for('update')
  if (!target) throw notFound('member_not_found')

  const nextRole = input.role ?? target.role
  const nextStatus = input.status ?? target.status
  const roleChanges = nextRole !== target.role
  const statusChanges = nextStatus !== target.status
  if (!roleChanges && !statusChanges)
    return { id: target.id, role: target.role, status: target.status }

  if (target.userId === ctx.user.id) throw conflict('self_change')

  const losesAdmin =
    target.role === 'admin' &&
    target.status === 'active' &&
    (nextRole !== 'admin' || nextStatus !== 'active')
  if (losesAdmin) {
    const admins = await db
      .select({ id: membership.id })
      .from(membership)
      .where(
        and(
          eq(membership.organizationId, organizationId),
          eq(membership.role, 'admin'),
          eq(membership.status, 'active'),
        ),
      )
      .for('update')
    if (admins.filter((admin) => admin.id !== target.id).length === 0) throw conflict('last_admin')
  }

  await db
    .update(membership)
    .set({ role: nextRole, status: nextStatus })
    .where(eq(membership.id, target.id))

  const audit = {
    organizationId,
    actorId: ctx.user.id,
    entityType: 'membership',
    entityId: target.id,
  }
  if (roleChanges) {
    await recordAudit(db, {
      ...audit,
      action: 'admin.member.role_changed',
      meta: { userId: target.userId, from: target.role, to: nextRole },
    })
  }
  if (statusChanges) {
    await recordAudit(db, {
      ...audit,
      action: nextStatus === 'active' ? 'admin.member.reactivated' : 'admin.member.deactivated',
      meta: { userId: target.userId },
    })
  }
  return { id: target.id, role: nextRole, status: nextStatus }
}
