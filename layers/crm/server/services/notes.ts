import { desc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import type { NoteDto, noteCreateSchema } from '../../shared/schemas'
import { crmNote } from '../db/schema'

/**
 * Internal notes of the advisory team. `crm.note.*` is granted to the
 * advisory team only, so founders are rejected even for their own team.
 */

export async function listNotes(db: Tx, ctx: RequestContext, teamId: string): Promise<NoteDto[]> {
  await requireTeamAccess(db, ctx, teamId, 'crm.note.read')
  const rows = await db
    .select({
      id: crmNote.id,
      teamId: crmNote.teamId,
      authorId: crmNote.authorId,
      authorName: user.name,
      body: crmNote.body,
      createdAt: crmNote.createdAt,
    })
    .from(crmNote)
    .leftJoin(user, eq(user.id, crmNote.authorId))
    .where(eq(crmNote.teamId, teamId))
    .orderBy(desc(crmNote.createdAt))
    .limit(200)
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))
}

export async function createNote(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof noteCreateSchema>,
): Promise<NoteDto> {
  await requireTeamAccess(db, ctx, teamId, 'crm.note.manage')
  const [row] = await db
    .insert(crmNote)
    .values({
      organizationId: ctx.organization.id,
      teamId,
      authorId: ctx.user.id,
      body: input.body,
    })
    .returning()
  return {
    id: row!.id,
    teamId,
    authorId: ctx.user.id,
    authorName: ctx.user.name,
    body: row!.body,
    createdAt: row!.createdAt.toISOString(),
  }
}

export async function deleteNote(db: Tx, ctx: RequestContext, noteId: string): Promise<void> {
  const [current] = await db
    .select({ id: crmNote.id, teamId: crmNote.teamId })
    .from(crmNote)
    .where(eq(crmNote.id, noteId))
  // Founders must not learn whether a note exists.
  if (!current || !ctx.canAccess('crm.note.read')) throw notFound('note_not_found')
  ctx.authorize('crm.note.manage', { teamId: current.teamId })
  await db.delete(crmNote).where(eq(crmNote.id, noteId))
}
