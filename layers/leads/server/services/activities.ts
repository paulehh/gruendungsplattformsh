import { eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { notFound } from '../../../core/shared/errors'
import type { activityCreateSchema, LeadsActivityDto } from '../../shared/schemas'
import { leadsActivity, leadsContact } from '../db/schema'
import { activityToDto, loadContact } from './contacts'

/** Records a call, meeting, e-mail or note for a contact of the own team. */
export async function addActivity(
  db: Tx,
  ctx: RequestContext,
  contactId: string,
  input: z.output<typeof activityCreateSchema>,
): Promise<LeadsActivityDto> {
  const contact = await loadContact(db, ctx, contactId, 'leads.contact.manage')
  const [created] = await db
    .insert(leadsActivity)
    .values({
      ...input,
      organizationId: ctx.organization.id,
      teamId: contact.teamId,
      contactId: contact.id,
      createdBy: ctx.user.id,
    })
    .returning()
  await db
    .update(leadsContact)
    .set({ updatedAt: new Date() })
    .where(eq(leadsContact.id, contact.id))
  return activityToDto(created!, ctx.user.name)
}

/** Removes an activity; any member of the team may do so (it is the team's log). */
export async function deleteActivity(
  db: Tx,
  ctx: RequestContext,
  activityId: string,
): Promise<void> {
  const [activity] = await db
    .select({ id: leadsActivity.id, teamId: leadsActivity.teamId })
    .from(leadsActivity)
    .where(eq(leadsActivity.id, activityId))
  if (!activity) throw notFound('leads_activity_not_found')
  ctx.authorize('leads.contact.manage', { teamId: activity.teamId })
  await db.delete(leadsActivity).where(eq(leadsActivity.id, activity.id))
}
