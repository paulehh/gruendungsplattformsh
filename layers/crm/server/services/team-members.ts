import { and, asc, eq, inArray } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { membership, team, teamMember, user } from '../../../core/server/db/schema'
import { recordAudit } from '../../../core/server/services/audit'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, notFound } from '../../../core/shared/errors'
import type {
  CrmTeamMemberCandidate,
  teamMemberAddSchema,
  teamMemberUpdateSchema,
} from '../../shared/schemas'

/**
 * Team membership after the invitation: the advisory team adds founders of
 * the organization to a team, changes their role in it or takes them out.
 * Membership decides which team data a founder sees, so adding and removing
 * are written to the audit log.
 */

/** Loads the team under row level security, then checks the right. */
async function loadTeam(db: Tx, ctx: RequestContext, teamId: string) {
  const [row] = await db.select({ id: team.id }).from(team).where(eq(team.id, teamId))
  if (!row) throw notFound('team_not_found')
  ctx.authorize('core.team.manage', { teamId })
  return row
}

/**
 * Active founders of the organization who are not in the team yet, each with
 * the teams they already belong to. The organization filter on `membership`
 * is explicit: row level security also shows a person's own memberships in
 * other organizations.
 */
export async function listMemberCandidates(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<CrmTeamMemberCandidate[]> {
  await loadTeam(db, ctx, teamId)
  const organizationId = ctx.organization.id

  const founders = await db
    .select({ userId: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(
      and(
        eq(membership.organizationId, organizationId),
        eq(membership.status, 'active'),
        eq(membership.role, 'founder'),
      ),
    )
    .orderBy(asc(user.name), asc(user.id))
  if (!founders.length) return []

  const teamRows = await db
    .select({ userId: teamMember.userId, teamId: team.id, name: team.name })
    .from(teamMember)
    .innerJoin(team, eq(team.id, teamMember.teamId))
    .where(
      and(
        eq(teamMember.organizationId, organizationId),
        inArray(
          teamMember.userId,
          founders.map((founder) => founder.userId),
        ),
      ),
    )
    .orderBy(asc(team.name), asc(team.id))

  const teamsByUser = new Map<string, Array<{ id: string; name: string }>>()
  for (const row of teamRows) {
    const list = teamsByUser.get(row.userId) ?? []
    list.push({ id: row.teamId, name: row.name })
    teamsByUser.set(row.userId, list)
  }
  return founders
    .map((founder) => ({ ...founder, teams: teamsByUser.get(founder.userId) ?? [] }))
    .filter((founder) => !founder.teams.some((item) => item.id === teamId))
    .map((founder) => ({ ...founder, teams: founder.teams.map((item) => item.name) }))
}

/** Adds an active founder of the organization to the team. */
export async function addTeamMember(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof teamMemberAddSchema>,
): Promise<{ userId: string }> {
  await loadTeam(db, ctx, teamId)
  const organizationId = ctx.organization.id

  // The id comes from the request: only an active founder of this
  // organization qualifies. Everything else looks the same (404).
  const [founder] = await db
    .select({ userId: membership.userId })
    .from(membership)
    .where(
      and(
        eq(membership.organizationId, organizationId),
        eq(membership.userId, input.userId),
        eq(membership.status, 'active'),
        eq(membership.role, 'founder'),
      ),
    )
  if (!founder) throw notFound('founder_not_found')

  const inserted = await db
    .insert(teamMember)
    .values({ organizationId, teamId, userId: founder.userId, position: input.position })
    .onConflictDoNothing()
    .returning({ id: teamMember.id })
  if (!inserted.length) throw conflict('already_team_member')

  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: 'crm.team_member.added',
    entityType: 'team',
    entityId: teamId,
    meta: { userId: founder.userId },
  })
  return { userId: founder.userId }
}

/** Changes the role of a person inside the team. */
export async function updateTeamMember(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  userId: string,
  input: z.output<typeof teamMemberUpdateSchema>,
): Promise<{ userId: string; position: string | null }> {
  await loadTeam(db, ctx, teamId)
  const [row] = await db
    .update(teamMember)
    .set({ position: input.position })
    .where(and(eq(teamMember.teamId, teamId), eq(teamMember.userId, userId)))
    .returning({ userId: teamMember.userId, position: teamMember.position })
  if (!row) throw notFound('team_member_not_found')
  return row
}

/**
 * Takes a person out of the team. Their membership in the organization and
 * everything they wrote for the team stay; they just no longer see the
 * team's data.
 */
export async function removeTeamMember(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  userId: string,
): Promise<void> {
  await loadTeam(db, ctx, teamId)
  const [row] = await db
    .delete(teamMember)
    .where(and(eq(teamMember.teamId, teamId), eq(teamMember.userId, userId)))
    .returning({ userId: teamMember.userId })
  if (!row) throw notFound('team_member_not_found')

  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'crm.team_member.removed',
    entityType: 'team',
    entityId: teamId,
    meta: { userId },
  })
}
