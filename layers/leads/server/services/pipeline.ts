import { and, asc, count, eq, inArray, isNotNull, lte, ne, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess } from '../../../core/server/services/teams'
import { invalid } from '../../../core/shared/errors'
import { addDays, todayKey } from '../../../core/shared/time'
import { insertAt } from '../../../ui/shared/kanban'
import { planStages } from '../../shared/pipeline'
import type {
  contactMoveSchema,
  LeadsBoardCard,
  LeadsBoardDto,
  LeadsContactKind,
  LeadsStageDto,
  LeadsTeamDto,
  stagesUpdateSchema,
} from '../../shared/schemas'
import { LEADS_CONTACT_KINDS } from '../../shared/schemas'
import { leadsContact, leadsStage } from '../db/schema'
import { assertStage, loadContact, selectSummaries, toSummary } from './contacts'

/** Days ahead in which a next step counts as upcoming (team tab, overview). */
export const UPCOMING_DAYS = 14

/** Stages of a team in order, with the number of contacts in each. */
export async function listStages(db: Tx, teamId: string): Promise<LeadsStageDto[]> {
  const rows = await db
    .select({
      id: leadsStage.id,
      name: leadsStage.name,
      position: leadsStage.position,
      contactCount: count(leadsContact.id),
    })
    .from(leadsStage)
    .leftJoin(leadsContact, eq(leadsContact.stageId, leadsStage.id))
    .where(eq(leadsStage.teamId, teamId))
    .groupBy(leadsStage.id)
    .orderBy(asc(leadsStage.position), asc(leadsStage.id))
  return rows
}

/** Replaces the pipeline of a team (see `stagesUpdateSchema`). */
export async function replaceStages(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof stagesUpdateSchema>,
): Promise<LeadsStageDto[]> {
  await requireTeamAccess(db, ctx, teamId, 'leads.contact.manage')
  const existing = await db
    .select({ id: leadsStage.id })
    .from(leadsStage)
    .where(eq(leadsStage.teamId, teamId))
  const plan = planStages(existing, input.stages)
  if (plan.unknown.length) throw invalid('leads_stage_invalid')

  if (plan.remove.length) {
    // Contacts of removed stages leave the pipeline (foreign key: set null).
    await db.delete(leadsStage).where(inArray(leadsStage.id, plan.remove))
  }
  for (const stage of plan.update) {
    await db
      .update(leadsStage)
      .set({ name: stage.name, position: stage.position })
      .where(eq(leadsStage.id, stage.id))
  }
  if (plan.create.length) {
    await db.insert(leadsStage).values(
      plan.create.map((stage) => ({
        organizationId: ctx.organization.id,
        teamId,
        name: stage.name,
        position: stage.position,
      })),
    )
  }
  return listStages(db, teamId)
}

const cardColumns = {
  id: leadsContact.id,
  name: leadsContact.name,
  company: leadsContact.company,
  kind: leadsContact.kind,
  nextStep: leadsContact.nextStep,
  nextStepOn: leadsContact.nextStepOn,
  stageId: leadsContact.stageId,
}

/** The pipeline of a team as Kanban columns; cards in their stored order. */
export async function getBoard(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<LeadsBoardDto> {
  await requireTeamAccess(db, ctx, teamId, 'leads.contact.read')
  const stages = await db
    .select({ id: leadsStage.id, name: leadsStage.name })
    .from(leadsStage)
    .where(eq(leadsStage.teamId, teamId))
    .orderBy(asc(leadsStage.position), asc(leadsStage.id))
  const contacts = await db
    .select(cardColumns)
    .from(leadsContact)
    .where(eq(leadsContact.teamId, teamId))
    .orderBy(
      asc(leadsContact.position),
      asc(sql`lower(${leadsContact.name})`),
      asc(leadsContact.id),
    )

  const card = ({ stageId: _stageId, ...rest }: (typeof contacts)[number]): LeadsBoardCard => rest
  return {
    stages: stages.map((stage) => ({
      ...stage,
      items: contacts.filter((contact) => contact.stageId === stage.id).map(card),
    })),
    unassigned: contacts.filter((contact) => !contact.stageId).map(card),
  }
}

/** Moves a contact on the board: into a stage of its team, at a position. */
export async function moveContact(
  db: Tx,
  ctx: RequestContext,
  contactId: string,
  input: z.output<typeof contactMoveSchema>,
): Promise<{ id: string; stageId: string; position: number }> {
  const contact = await loadContact(db, ctx, contactId, 'leads.contact.manage')
  await assertStage(db, contact.teamId, input.stageId)

  const siblings = await db
    .select({ id: leadsContact.id })
    .from(leadsContact)
    .where(and(eq(leadsContact.stageId, input.stageId), ne(leadsContact.id, contact.id)))
    .orderBy(
      asc(leadsContact.position),
      asc(sql`lower(${leadsContact.name})`),
      asc(leadsContact.id),
    )
  const ordered = insertAt(
    siblings.map((sibling) => sibling.id),
    contact.id,
    input.position,
  )
  const positions = sql.join(
    ordered.map((id, index) => sql`when ${id}::uuid then ${index}::int`),
    sql` `,
  )
  await db
    .update(leadsContact)
    .set({
      stageId: input.stageId,
      position: sql`(case ${leadsContact.id} ${positions} end)`,
      updatedAt: sql`case when ${leadsContact.id} = ${contact.id}::uuid then now() else ${leadsContact.updatedAt} end`,
    })
    .where(inArray(leadsContact.id, ordered))
  return { id: contact.id, stageId: input.stageId, position: ordered.indexOf(contact.id) }
}

/** Pipeline page header and team tab: stages, counts and the next steps due soon. */
export async function getTeamOverview(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  today: string = todayKey(),
): Promise<LeadsTeamDto> {
  const teamRow = await requireTeamAccess(db, ctx, teamId, 'leads.contact.read')
  const stages = await listStages(db, teamId)
  const kinds = await db
    .select({ kind: leadsContact.kind, total: count() })
    .from(leadsContact)
    .where(eq(leadsContact.teamId, teamId))
    .groupBy(leadsContact.kind)
  const byKind = Object.fromEntries(
    LEADS_CONTACT_KINDS.map((kind) => [kind, kinds.find((row) => row.kind === kind)?.total ?? 0]),
  ) as Record<LeadsContactKind, number>
  const upcoming = await selectSummaries(
    db,
    and(
      eq(leadsContact.teamId, teamId),
      isNotNull(leadsContact.nextStepOn),
      lte(leadsContact.nextStepOn, addDays(today, UPCOMING_DAYS)),
    ),
  )
    .orderBy(
      asc(leadsContact.nextStepOn),
      asc(sql`lower(${leadsContact.name})`),
      asc(leadsContact.id),
    )
    .limit(10)
  return {
    team: teamRow,
    stages,
    contactCount: kinds.reduce((sum, row) => sum + row.total, 0),
    byKind,
    upcoming: upcoming.map(toSummary),
  }
}
