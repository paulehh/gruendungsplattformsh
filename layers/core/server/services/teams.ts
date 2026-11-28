import type { SQL } from 'drizzle-orm'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { notFound } from '../../shared/errors'
import type { TeamScope } from '../../shared/policy'
import type { TeamDetailDto, TeamSummaryDto } from '../../shared/schemas'
import type { Tx } from '../db/client'
import { team, teamMember, teamPhase, university, user } from '../db/schema'
import type { RequestContext } from './context'

/**
 * SQL condition that narrows a query to the teams the actor may see.
 * `undefined` means "no restriction" (advisory team).
 */
export function teamCondition(scope: TeamScope, column: AnyPgColumn): SQL | undefined {
  if (scope.all) return undefined
  if (scope.teamIds.length === 0) return sql`false`
  return inArray(column, [...scope.teamIds])
}

export async function listTeams(db: Tx, ctx: RequestContext): Promise<TeamSummaryDto[]> {
  const scope = ctx.teamScope('core.team.read')
  return db
    .select({
      id: team.id,
      name: team.name,
      tagline: team.tagline,
      status: team.status,
      phaseId: team.phaseId,
      phaseName: teamPhase.name,
      universityName: university.name,
    })
    .from(team)
    .leftJoin(teamPhase, eq(teamPhase.id, team.phaseId))
    .leftJoin(university, eq(university.id, team.universityId))
    .where(teamCondition(scope, team.id))
    .orderBy(asc(team.name))
}

/**
 * Loads a team the actor may read. Answers 404 for unknown teams and 403 for
 * teams of the same organization the actor has no access to.
 */
export async function getTeam(db: Tx, ctx: RequestContext, teamId: string): Promise<TeamDetailDto> {
  const [row] = await db
    .select({
      id: team.id,
      name: team.name,
      tagline: team.tagline,
      description: team.description,
      status: team.status,
      phaseId: team.phaseId,
      phaseName: teamPhase.name,
      universityId: team.universityId,
      universityName: university.name,
      leadAdvisorId: team.leadAdvisorId,
      leadAdvisorName: user.name,
      foundedOn: team.foundedOn,
      createdAt: team.createdAt,
    })
    .from(team)
    .leftJoin(teamPhase, eq(teamPhase.id, team.phaseId))
    .leftJoin(university, eq(university.id, team.universityId))
    .leftJoin(user, eq(user.id, team.leadAdvisorId))
    .where(eq(team.id, teamId))
  if (!row) throw notFound('team_not_found')
  ctx.authorize('core.team.read', { teamId })

  const members = await db
    .select({
      userId: teamMember.userId,
      name: user.name,
      email: user.email,
      position: teamMember.position,
    })
    .from(teamMember)
    .innerJoin(user, eq(user.id, teamMember.userId))
    .where(eq(teamMember.teamId, teamId))
    .orderBy(asc(user.name))

  return { ...row, createdAt: row.createdAt.toISOString(), members }
}

/** Cheap existence + access check for services that only need the team id. */
export async function requireTeamAccess(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  action: string,
): Promise<{ id: string; name: string }> {
  const [row] = await db
    .select({ id: team.id, name: team.name })
    .from(team)
    .where(and(eq(team.id, teamId)))
  if (!row) throw notFound('team_not_found')
  ctx.authorize(action, { teamId })
  return row
}
