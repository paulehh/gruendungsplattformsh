import type { SQL } from 'drizzle-orm'
import { and, asc, count, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import {
  membership,
  task,
  team,
  teamMember,
  teamPhase,
  university,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { notFound } from '../../../core/shared/errors'
import { insertAt } from '../../../ui/shared/kanban'
import type {
  CrmBoardDto,
  CrmBoardTeam,
  CrmMetaDto,
  CrmTeamListDto,
  CrmTeamRow,
  TeamListQuery,
  TeamSortField,
  teamCreateSchema,
  teamMoveSchema,
  teamUpdateSchema,
} from '../../shared/schemas'

/**
 * Team administration for the advisory team: table, Kanban board, create,
 * update, move. Explicit imports only – usable outside Nitro.
 */

// Correlated subselects. Only use them in queries that join another table:
// drizzle drops the table qualifier in single-table selects.
const memberCount = sql<number>`(select count(*)::int from ${teamMember} where ${teamMember.teamId} = ${team.id})`
const openTaskCount = sql<number>`(select count(*)::int from ${task} where ${task.teamId} = ${team.id} and ${task.status} in ('open', 'in_progress'))`

const SORT_EXPRESSIONS: Record<TeamSortField, SQL> = {
  name: sql`lower(${team.name})`,
  phase: sql`${teamPhase.position}`,
  university: sql`lower(${university.name})`,
  leadAdvisor: sql`lower(${user.name})`,
  status: sql`${team.status}`,
  memberCount,
  openTaskCount,
  createdAt: sql`${team.createdAt}`,
}

/** Escapes `%`, `_` and `\` so user input is matched literally by LIKE. */
function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
}

export type TeamTableFilter = Pick<TeamListQuery, 'q' | 'phaseId' | 'status' | 'sort' | 'order'>

function teamTableWhere(filter: TeamTableFilter) {
  return and(
    filter.q
      ? or(ilike(team.name, likePattern(filter.q)), ilike(team.tagline, likePattern(filter.q)))
      : undefined,
    filter.phaseId ? eq(team.phaseId, filter.phaseId) : undefined,
    filter.status ? eq(team.status, filter.status) : undefined,
  )
}

/**
 * Rows of the team table with search, filters and sorting – one page for the
 * table, all rows (up to `limit`) for the list export. Checks no rights.
 */
export async function selectTeamTableRows(
  db: Tx,
  filter: TeamTableFilter,
  page: { limit: number; offset: number },
): Promise<CrmTeamRow[]> {
  const direction = sql.raw(filter.order === 'desc' ? 'desc' : 'asc')
  const rows = await db
    .select({
      id: team.id,
      name: team.name,
      tagline: team.tagline,
      status: team.status,
      phaseId: team.phaseId,
      phaseName: teamPhase.name,
      universityName: university.name,
      leadAdvisorName: user.name,
      memberCount,
      openTaskCount,
      createdAt: team.createdAt,
    })
    .from(team)
    .leftJoin(teamPhase, eq(teamPhase.id, team.phaseId))
    .leftJoin(university, eq(university.id, team.universityId))
    .leftJoin(user, eq(user.id, team.leadAdvisorId))
    .where(teamTableWhere(filter))
    .orderBy(
      sql`${SORT_EXPRESSIONS[filter.sort]} ${direction} nulls last`,
      asc(team.name),
      asc(team.id),
    )
    .limit(page.limit)
    .offset(page.offset)
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))
}

export async function listTeamsForTable(
  db: Tx,
  ctx: RequestContext,
  query: TeamListQuery,
): Promise<CrmTeamListDto> {
  ctx.authorize('crm.board.read')
  // One query per round trip: a transaction has a single connection, so the
  // statements run one after the other anyway.
  const items = await selectTeamTableRows(db, query, {
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
  })
  const totals = await db.select({ total: count() }).from(team).where(teamTableWhere(query))
  return { items, total: totals[0]?.total ?? 0 }
}

export async function getBoard(db: Tx, ctx: RequestContext): Promise<CrmBoardDto> {
  ctx.authorize('crm.board.read')

  const phases = await db
    .select({ id: teamPhase.id, name: teamPhase.name, description: teamPhase.description })
    .from(teamPhase)
    .orderBy(asc(teamPhase.position), asc(teamPhase.name))
  const teams = await db
    .select({
      id: team.id,
      name: team.name,
      tagline: team.tagline,
      status: team.status,
      phaseId: team.phaseId,
      universityName: university.name,
      leadAdvisorName: user.name,
      openTaskCount,
    })
    .from(team)
    .leftJoin(university, eq(university.id, team.universityId))
    .leftJoin(user, eq(user.id, team.leadAdvisorId))
    .where(ne(team.status, 'archived'))
    .orderBy(asc(team.phasePosition), asc(team.name))

  const byPhase = new Map<string, CrmBoardTeam[]>(phases.map((phase) => [phase.id, []]))
  const unassigned: CrmBoardTeam[] = []
  for (const { phaseId, ...card } of teams) {
    const column = phaseId ? byPhase.get(phaseId) : undefined
    if (column) column.push(card)
    else unassigned.push(card)
  }
  return {
    columns: phases.map((phase) => ({ ...phase, items: byPhase.get(phase.id) ?? [] })),
    unassigned,
  }
}

/** Options for the selects in team forms and filters. */
export async function getMeta(db: Tx, ctx: RequestContext): Promise<CrmMetaDto> {
  ctx.authorize('crm.board.read')

  const phases = await db
    .select({ id: teamPhase.id, name: teamPhase.name })
    .from(teamPhase)
    .orderBy(asc(teamPhase.position), asc(teamPhase.name))
  const universities = await db
    .select({ id: university.id, name: university.name })
    .from(university)
    .orderBy(sql`${university.isHome} desc`, asc(university.name))
  const advisors = await db
    .select({ id: user.id, name: user.name })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(
      and(
        eq(membership.organizationId, ctx.organization.id),
        eq(membership.status, 'active'),
        inArray(membership.role, ['advisor', 'admin']),
      ),
    )
    .orderBy(asc(user.name))
  return { phases, universities, advisors }
}

/**
 * Ids from user input are loaded under row level security before they are
 * stored: foreign key checks alone would accept another organization's rows.
 */
async function assertReferences(
  db: Tx,
  ctx: RequestContext,
  input: { phaseId?: string | null; universityId?: string | null; leadAdvisorId?: string | null },
): Promise<void> {
  if (input.phaseId) {
    const [row] = await db
      .select({ id: teamPhase.id })
      .from(teamPhase)
      .where(eq(teamPhase.id, input.phaseId))
    if (!row) throw notFound('phase_not_found')
  }
  if (input.universityId) {
    const [row] = await db
      .select({ id: university.id })
      .from(university)
      .where(eq(university.id, input.universityId))
    if (!row) throw notFound('university_not_found')
  }
  if (input.leadAdvisorId) {
    const [row] = await db
      .select({ id: membership.id })
      .from(membership)
      .where(
        and(
          eq(membership.organizationId, ctx.organization.id),
          eq(membership.userId, input.leadAdvisorId),
          eq(membership.status, 'active'),
          inArray(membership.role, ['advisor', 'admin']),
        ),
      )
    if (!row) throw notFound('advisor_not_found')
  }
}

async function nextPosition(db: Tx, phaseId: string): Promise<number> {
  const [row] = await db
    .select({ next: sql<number>`coalesce(max(${team.phasePosition}), -1)::int + 1` })
    .from(team)
    .where(eq(team.phaseId, phaseId))
  return row?.next ?? 0
}

export async function createTeam(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof teamCreateSchema>,
): Promise<{ id: string }> {
  ctx.authorize('core.team.manage')
  await assertReferences(db, ctx, input)

  let phaseId = input.phaseId
  if (!phaseId) {
    const [first] = await db
      .select({ id: teamPhase.id })
      .from(teamPhase)
      .orderBy(asc(teamPhase.position))
      .limit(1)
    phaseId = first?.id ?? null
  }

  const [row] = await db
    .insert(team)
    .values({
      organizationId: ctx.organization.id,
      name: input.name,
      tagline: input.tagline,
      description: input.description,
      universityId: input.universityId,
      phaseId,
      phasePosition: phaseId ? await nextPosition(db, phaseId) : 0,
      leadAdvisorId: input.leadAdvisorId,
      foundedOn: input.foundedOn,
    })
    .returning({ id: team.id })
  return row!
}

export async function updateTeam(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof teamUpdateSchema>,
): Promise<{ id: string }> {
  const [current] = await db
    .select({ id: team.id, phaseId: team.phaseId })
    .from(team)
    .where(eq(team.id, teamId))
  if (!current) throw notFound('team_not_found')
  ctx.authorize('core.team.manage', { teamId })
  await assertReferences(db, ctx, input)

  if (Object.values(input).every((value) => value === undefined)) return { id: teamId }

  const phaseChanged = input.phaseId !== undefined && input.phaseId !== current.phaseId
  await db
    .update(team)
    .set({
      ...input,
      // A team that changes its phase through the form goes to the end of the column.
      phasePosition: phaseChanged
        ? input.phaseId
          ? await nextPosition(db, input.phaseId)
          : 0
        : undefined,
    })
    .where(eq(team.id, teamId))
  return { id: teamId }
}

/** Kanban move: puts the team at `position` of a phase and renumbers that phase. */
export async function moveTeam(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof teamMoveSchema>,
): Promise<{ id: string; phaseId: string; position: number }> {
  const [current] = await db.select({ id: team.id }).from(team).where(eq(team.id, teamId))
  if (!current) throw notFound('team_not_found')
  ctx.authorize('core.team.manage', { teamId })
  await assertReferences(db, ctx, { phaseId: input.phaseId })

  const siblings = await db
    .select({ id: team.id })
    .from(team)
    .where(and(eq(team.phaseId, input.phaseId), ne(team.id, teamId)))
    .orderBy(asc(team.phasePosition), asc(team.name))
  const ordered = insertAt(
    siblings.map((sibling) => sibling.id),
    teamId,
    input.position,
  )

  const positions = sql.join(
    ordered.map((id, index) => sql`when ${id}::uuid then ${index}::int`),
    sql` `,
  )
  await db
    .update(team)
    .set({ phaseId: input.phaseId, phasePosition: sql`(case ${team.id} ${positions} end)` })
    .where(inArray(team.id, ordered))

  return { id: teamId, phaseId: input.phaseId, position: ordered.indexOf(teamId) }
}
