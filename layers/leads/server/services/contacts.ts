import type { SQL } from 'drizzle-orm'
import { and, asc, count, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess } from '../../../core/server/services/teams'
import { invalid, notFound } from '../../../core/shared/errors'
import type {
  ContactListQuery,
  contactCreateSchema,
  contactUpdateSchema,
  LeadsActivityDto,
  LeadsContactDto,
  LeadsContactPageDto,
  LeadsContactSummaryDto,
} from '../../shared/schemas'
import { LEADS_PAGE_SIZE } from '../../shared/schemas'
import { leadsActivity, leadsContact, leadsStage } from '../db/schema'

export type LeadsAction = 'leads.contact.read' | 'leads.contact.manage'
type ContactRow = typeof leadsContact.$inferSelect

/**
 * Loads a contact under row level security and checks the action for its
 * team: a contact of another organization is "not found" (404), one of
 * another team of the same organization is forbidden (403).
 */
export async function loadContact(
  db: Tx,
  ctx: RequestContext,
  contactId: string,
  action: LeadsAction,
): Promise<ContactRow> {
  const [row] = await db.select().from(leadsContact).where(eq(leadsContact.id, contactId))
  if (!row) throw notFound('leads_contact_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row
}

/** A stage id from the input must be a stage of the same team (loaded under RLS). */
export async function assertStage(db: Tx, teamId: string, stageId: string): Promise<void> {
  const [stage] = await db
    .select({ id: leadsStage.id })
    .from(leadsStage)
    .where(and(eq(leadsStage.id, stageId), eq(leadsStage.teamId, teamId)))
  if (!stage) throw invalid('leads_stage_invalid')
}

/** Position after the last card of a stage. */
async function endOfStage(db: Tx, stageId: string): Promise<number> {
  const [row] = await db
    .select({ last: sql<number | null>`max(${leadsContact.position})` })
    .from(leadsContact)
    .where(eq(leadsContact.stageId, stageId))
  return row?.last == null ? 0 : Number(row.last) + 1
}

const lastActivityOn = sql<string | null>`(
  select max(${leadsActivity.happenedOn})::text from ${leadsActivity}
  where ${leadsActivity.contactId} = ${leadsContact.id}
)`

const summaryColumns = {
  contact: leadsContact,
  stageName: leadsStage.name,
  lastActivityOn,
}

export function toSummary(row: {
  contact: ContactRow
  stageName: string | null
  lastActivityOn: string | null
}): LeadsContactSummaryDto {
  const { contact } = row
  return {
    id: contact.id,
    teamId: contact.teamId,
    name: contact.name,
    company: contact.company,
    role: contact.role,
    kind: contact.kind,
    stageId: contact.stageId,
    stageName: row.stageName,
    nextStep: contact.nextStep,
    nextStepOn: contact.nextStepOn,
    lastActivityOn: row.lastActivityOn,
    updatedAt: contact.updatedAt.toISOString(),
  }
}

/** Selects contact summaries (with stage name and last activity) matching `where`. */
export function selectSummaries(db: Tx, where: SQL | undefined) {
  return db
    .select(summaryColumns)
    .from(leadsContact)
    .leftJoin(leadsStage, eq(leadsStage.id, leadsContact.stageId))
    .where(where)
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`)

/** Contacts of one team, filtered, sorted and paginated; stable order. */
export async function listContacts(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  query: ContactListQuery,
): Promise<LeadsContactPageDto> {
  await requireTeamAccess(db, ctx, teamId, 'leads.contact.read')
  const search = query.q ? `%${escapeLike(query.q)}%` : undefined
  const where = and(
    eq(leadsContact.teamId, teamId),
    query.kind ? eq(leadsContact.kind, query.kind) : undefined,
    query.stage === 'none'
      ? isNull(leadsContact.stageId)
      : query.stage
        ? eq(leadsContact.stageId, query.stage)
        : undefined,
    search
      ? or(
          ilike(leadsContact.name, search),
          ilike(leadsContact.company, search),
          ilike(leadsContact.role, search),
        )
      : undefined,
  )
  const byName = [asc(sql`lower(${leadsContact.name})`), asc(leadsContact.id)]
  const order =
    query.sort === 'nextStep'
      ? [sql`${leadsContact.nextStepOn} asc nulls last`, ...byName]
      : query.sort === 'updated'
        ? [desc(leadsContact.updatedAt), asc(leadsContact.id)]
        : byName

  const [totals] = await db.select({ total: count() }).from(leadsContact).where(where)
  const rows = await selectSummaries(db, where)
    .orderBy(...order)
    .limit(LEADS_PAGE_SIZE)
    .offset((query.page - 1) * LEADS_PAGE_SIZE)
  return {
    items: rows.map(toSummary),
    total: totals?.total ?? 0,
    page: query.page,
    pageSize: LEADS_PAGE_SIZE,
  }
}

/** A contact with its activities, newest first. */
export async function getContact(
  db: Tx,
  ctx: RequestContext,
  contactId: string,
): Promise<LeadsContactDto> {
  const contact = await loadContact(db, ctx, contactId, 'leads.contact.read')
  const [row] = await selectSummaries(db, eq(leadsContact.id, contact.id))
  const [teamRow] = await db
    .select({ name: team.name })
    .from(team)
    .where(eq(team.id, contact.teamId))
  const activities = await db
    .select({ activity: leadsActivity, createdByName: user.name })
    .from(leadsActivity)
    .leftJoin(user, eq(user.id, leadsActivity.createdBy))
    .where(eq(leadsActivity.contactId, contact.id))
    .orderBy(desc(leadsActivity.happenedOn), desc(leadsActivity.createdAt), desc(leadsActivity.id))
  return {
    ...toSummary(row!),
    teamName: teamRow?.name ?? '',
    email: contact.email,
    phone: contact.phone,
    notes: contact.notes,
    createdAt: contact.createdAt.toISOString(),
    activities: activities.map(({ activity, createdByName }) =>
      activityToDto(activity, createdByName),
    ),
  }
}

export function activityToDto(
  activity: typeof leadsActivity.$inferSelect,
  createdByName: string | null,
): LeadsActivityDto {
  return {
    id: activity.id,
    kind: activity.kind,
    body: activity.body,
    happenedOn: activity.happenedOn,
    createdByName,
    createdAt: activity.createdAt.toISOString(),
  }
}

export async function createContact(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof contactCreateSchema>,
): Promise<LeadsContactDto> {
  await requireTeamAccess(db, ctx, teamId, 'leads.contact.manage')
  if (input.stageId) await assertStage(db, teamId, input.stageId)
  const [created] = await db
    .insert(leadsContact)
    .values({
      ...input,
      organizationId: ctx.organization.id,
      teamId,
      position: input.stageId ? await endOfStage(db, input.stageId) : 0,
      createdBy: ctx.user.id,
    })
    .returning({ id: leadsContact.id })
  return getContact(db, ctx, created!.id)
}

export async function updateContact(
  db: Tx,
  ctx: RequestContext,
  contactId: string,
  input: z.output<typeof contactUpdateSchema>,
): Promise<LeadsContactDto> {
  const contact = await loadContact(db, ctx, contactId, 'leads.contact.manage')
  const changes: Partial<typeof leadsContact.$inferInsert> = { ...input, updatedAt: new Date() }
  if (input.stageId !== undefined && input.stageId !== contact.stageId) {
    if (input.stageId) {
      await assertStage(db, contact.teamId, input.stageId)
      changes.position = await endOfStage(db, input.stageId)
    } else {
      changes.position = 0
    }
  }
  await db.update(leadsContact).set(changes).where(eq(leadsContact.id, contact.id))
  return getContact(db, ctx, contact.id)
}

export async function deleteContact(db: Tx, ctx: RequestContext, contactId: string): Promise<void> {
  const contact = await loadContact(db, ctx, contactId, 'leads.contact.manage')
  await db.delete(leadsContact).where(eq(leadsContact.id, contact.id))
}
