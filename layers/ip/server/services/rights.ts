import type { SQL } from 'drizzle-orm'
import { and, asc, count, eq, ilike, inArray, notInArray, or } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import type { IpRightKind } from '../../shared/rights'
import { ACTIVE_STATUSES, CLOSED_STATUSES } from '../../shared/rights'
import type {
  IpDeadlineDto,
  IpRightDto,
  IpRightPageDto,
  IpRightSummaryDto,
  IpStatusSummary,
  RightListQuery,
  rightCreateSchema,
  rightUpdateSchema,
} from '../../shared/schemas'
import { IP_PAGE_SIZE } from '../../shared/schemas'
import { ipDeadline, ipDocument, ipRight } from '../db/schema'

type RightRow = typeof ipRight.$inferSelect
type DeadlineRow = typeof ipDeadline.$inferSelect

export function deadlineToDto(row: DeadlineRow): IpDeadlineDto {
  return {
    id: row.id,
    rightId: row.rightId,
    title: row.title,
    dueDate: row.dueDate,
    note: row.note,
    reminderDays: row.reminderDays,
    done: row.done,
    doneAt: row.doneAt?.toISOString() ?? null,
  }
}

/**
 * Loads a right under row level security and checks the action for its team:
 * another organization's right is "not found" (404), a right of another team
 * of the same organization is forbidden (403).
 */
export async function loadRight(
  db: Tx,
  ctx: RequestContext,
  rightId: string,
  action: 'ip.right.read' | 'ip.right.manage',
): Promise<{ right: RightRow; teamName: string }> {
  const [row] = await db
    .select({ right: ipRight, teamName: team.name })
    .from(ipRight)
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(eq(ipRight.id, rightId))
  if (!row) throw notFound('ip_right_not_found')
  ctx.authorize(action, { teamId: row.right.teamId })
  return row
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`)

/** Next open deadline, open deadline count and document count per right (no N+1). */
async function summarize(
  db: Tx,
  rows: Array<{ right: RightRow; teamName: string }>,
): Promise<IpRightSummaryDto[]> {
  const ids = rows.map((row) => row.right.id)
  const openDeadlines = ids.length
    ? await db
        .select({
          id: ipDeadline.id,
          rightId: ipDeadline.rightId,
          title: ipDeadline.title,
          dueDate: ipDeadline.dueDate,
        })
        .from(ipDeadline)
        .where(and(inArray(ipDeadline.rightId, ids), eq(ipDeadline.done, false)))
        .orderBy(asc(ipDeadline.dueDate), asc(ipDeadline.id))
    : []
  const documentCounts = ids.length
    ? await db
        .select({ rightId: ipDocument.rightId, total: count() })
        .from(ipDocument)
        .where(inArray(ipDocument.rightId, ids))
        .groupBy(ipDocument.rightId)
    : []

  return rows.map(({ right, teamName }) => {
    const open = openDeadlines.filter((deadline) => deadline.rightId === right.id)
    const next = open[0]
    return {
      id: right.id,
      teamId: right.teamId,
      teamName,
      kind: right.kind,
      title: right.title,
      status: right.status,
      office: right.office,
      applicationNumber: right.applicationNumber,
      filingDate: right.filingDate,
      nextDeadline: next ? { id: next.id, title: next.title, dueDate: next.dueDate } : null,
      openDeadlineCount: open.length,
      documentCount: documentCounts.find((entry) => entry.rightId === right.id)?.total ?? 0,
      updatedAt: right.updatedAt.toISOString(),
    }
  })
}

/** Rights the actor may see, filtered and paginated; stable order. */
export async function listRights(
  db: Tx,
  ctx: RequestContext,
  query: RightListQuery,
): Promise<IpRightPageDto> {
  const scope = ctx.teamScope('ip.right.read')
  if (query.teamId) await requireTeamAccess(db, ctx, query.teamId, 'ip.right.read')

  const search = query.q ? `%${escapeLike(query.q)}%` : undefined
  const where: SQL | undefined = and(
    teamCondition(scope, ipRight.teamId),
    query.teamId ? eq(ipRight.teamId, query.teamId) : undefined,
    query.kind ? eq(ipRight.kind, query.kind) : undefined,
    query.status ? eq(ipRight.status, query.status) : undefined,
    search ? or(ilike(ipRight.title, search), ilike(ipRight.applicationNumber, search)) : undefined,
  )

  const [totals] = await db.select({ total: count() }).from(ipRight).where(where)
  const rows = await db
    .select({ right: ipRight, teamName: team.name })
    .from(ipRight)
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(where)
    .orderBy(asc(team.name), asc(ipRight.title), asc(ipRight.id))
    .limit(IP_PAGE_SIZE)
    .offset((query.page - 1) * IP_PAGE_SIZE)

  return {
    items: await summarize(db, rows),
    total: totals?.total ?? 0,
    page: query.page,
    pageSize: IP_PAGE_SIZE,
  }
}

/** All rights of one team (team page, team tab). */
export async function listTeamRights(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<{ team: { id: string; name: string }; rights: IpRightSummaryDto[] }> {
  const found = await requireTeamAccess(db, ctx, teamId, 'ip.right.read')
  const rows = await db
    .select({ right: ipRight, teamName: team.name })
    .from(ipRight)
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(eq(ipRight.teamId, teamId))
    .orderBy(asc(ipRight.title), asc(ipRight.id))
  return { team: found, rights: await summarize(db, rows) }
}

export async function getRight(db: Tx, ctx: RequestContext, rightId: string): Promise<IpRightDto> {
  const { right, teamName } = await loadRight(db, ctx, rightId, 'ip.right.read')
  const deadlines = await db
    .select()
    .from(ipDeadline)
    .where(eq(ipDeadline.rightId, rightId))
    .orderBy(asc(ipDeadline.dueDate), asc(ipDeadline.id))
  const documents = await db
    .select({
      id: ipDocument.id,
      name: ipDocument.name,
      mime: ipDocument.mime,
      sizeBytes: ipDocument.sizeBytes,
      uploadedAt: ipDocument.uploadedAt,
      uploadedByName: user.name,
    })
    .from(ipDocument)
    .leftJoin(user, eq(user.id, ipDocument.uploadedBy))
    .where(eq(ipDocument.rightId, rightId))
    .orderBy(asc(ipDocument.name), asc(ipDocument.id))

  return {
    id: right.id,
    teamId: right.teamId,
    teamName,
    kind: right.kind,
    title: right.title,
    status: right.status,
    applicant: right.applicant,
    office: right.office,
    applicationNumber: right.applicationNumber,
    filingDate: right.filingDate,
    priorityDate: right.priorityDate,
    publicationDate: right.publicationDate,
    grantDate: right.grantDate,
    costsTotal: right.costsTotal,
    notes: right.notes,
    ftoNotes: right.ftoNotes,
    createdAt: right.createdAt.toISOString(),
    updatedAt: right.updatedAt.toISOString(),
    deadlines: deadlines.map(deadlineToDto),
    documents: documents.map((doc) => ({ ...doc, uploadedAt: doc.uploadedAt.toISOString() })),
  }
}

export async function createRight(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof rightCreateSchema>,
): Promise<IpRightDto> {
  // Loaded under RLS first: another organization's team id is "not found".
  await requireTeamAccess(db, ctx, input.teamId, 'ip.right.manage')
  const [row] = await db
    .insert(ipRight)
    .values({
      organizationId: ctx.organization.id,
      teamId: input.teamId,
      kind: input.kind,
      title: input.title,
      status: input.status,
      createdBy: ctx.user.id,
    })
    .returning({ id: ipRight.id })
  return getRight(db, ctx, row!.id)
}

export async function updateRight(
  db: Tx,
  ctx: RequestContext,
  rightId: string,
  input: z.output<typeof rightUpdateSchema>,
): Promise<IpRightDto> {
  await loadRight(db, ctx, rightId, 'ip.right.manage')
  const { costsTotal, ...rest } = input
  await db
    .update(ipRight)
    .set({
      ...rest,
      ...(costsTotal === undefined
        ? {}
        : { costsTotal: costsTotal === null ? null : costsTotal.toFixed(2) }),
      updatedAt: new Date(),
    })
    .where(eq(ipRight.id, rightId))
  return getRight(db, ctx, rightId)
}

/**
 * Deletes a right with its deadlines and documents. Returns the storage keys
 * of the documents; the caller removes the files after the commit.
 */
export async function deleteRight(db: Tx, ctx: RequestContext, rightId: string): Promise<string[]> {
  await loadRight(db, ctx, rightId, 'ip.right.manage')
  const files = await db
    .select({ fileKey: ipDocument.fileKey })
    .from(ipDocument)
    .where(eq(ipDocument.rightId, rightId))
  await db.delete(ipRight).where(eq(ipRight.id, rightId))
  return files.map((file) => file.fileKey)
}

/**
 * Storage keys of all documents of a team, for deleting the team (core
 * `registerTeamFileSource`). Checks no rights: the core has checked them.
 */
export async function teamFileKeys(db: Tx, teamId: string): Promise<string[]> {
  const files = await db
    .select({ fileKey: ipDocument.fileKey })
    .from(ipDocument)
    .innerJoin(ipRight, eq(ipRight.id, ipDocument.rightId))
    .where(eq(ipRight.teamId, teamId))
  return files.map((file) => file.fileKey)
}

/** Compact status of a team's rights (readiness hint, AI context). */
export async function teamStatusSummary(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<IpStatusSummary> {
  ctx.authorize('ip.right.read', { teamId })
  const rights = await db
    .select({ id: ipRight.id, kind: ipRight.kind, status: ipRight.status })
    .from(ipRight)
    .where(eq(ipRight.teamId, teamId))
  const byKind: Partial<Record<IpRightKind, number>> = {}
  for (const right of rights) byKind[right.kind] = (byKind[right.kind] ?? 0) + 1

  const [next] = await db
    .select({ title: ipDeadline.title, dueDate: ipDeadline.dueDate })
    .from(ipDeadline)
    .innerJoin(ipRight, eq(ipRight.id, ipDeadline.rightId))
    .where(
      and(
        eq(ipRight.teamId, teamId),
        eq(ipDeadline.done, false),
        notInArray(ipRight.status, [...CLOSED_STATUSES]),
      ),
    )
    .orderBy(asc(ipDeadline.dueDate), asc(ipDeadline.id))
    .limit(1)

  return {
    total: rights.length,
    active: rights.filter((right) => ACTIVE_STATUSES.includes(right.status)).length,
    byKind,
    // Overdue deadlines come first – they are the most urgent.
    nextDeadline: next ?? null,
  }
}
