import { and, asc, count, desc, eq, inArray } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import type { LinkInput } from '../../../core/server/services/links'
import { assertBelowLinkLimit, toLinkDto } from '../../../core/server/services/links'
import { requireTeamAccess } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import type { LinkDto } from '../../../core/shared/links'
import type { NoteDto, noteCreateSchema } from '../../shared/schemas'
import { crmNote, crmNoteLink } from '../db/schema'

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
    .orderBy(desc(crmNote.createdAt), desc(crmNote.id))
    .limit(200)
  const removable = ctx.can('crm.note.manage', { teamId })
  const links = new Map<string, LinkDto[]>()
  if (rows.length) {
    const linkRows = await db
      .select()
      .from(crmNoteLink)
      .where(
        inArray(
          crmNoteLink.noteId,
          rows.map((row) => row.id),
        ),
      )
      .orderBy(asc(crmNoteLink.createdAt), asc(crmNoteLink.id))
    for (const row of linkRows) {
      links.set(row.noteId, [...(links.get(row.noteId) ?? []), toLinkDto(row, removable)])
    }
  }
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    links: links.get(row.id) ?? [],
  }))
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
    links: [],
  }
}

/** Loads a note under RLS for a change; founders must not learn whether it exists. */
async function loadNoteForChange(db: Tx, ctx: RequestContext, noteId: string) {
  const [current] = await db
    .select({ id: crmNote.id, teamId: crmNote.teamId })
    .from(crmNote)
    .where(eq(crmNote.id, noteId))
  if (!current || !ctx.canAccess('crm.note.read')) throw notFound('note_not_found')
  ctx.authorize('crm.note.manage', { teamId: current.teamId })
  return current
}

export async function deleteNote(db: Tx, ctx: RequestContext, noteId: string): Promise<void> {
  await loadNoteForChange(db, ctx, noteId)
  await db.delete(crmNote).where(eq(crmNote.id, noteId))
}

/** Adds a link to a file to a note (N1), e.g. the protocol of the meeting. */
export async function addNoteLink(
  db: Tx,
  ctx: RequestContext,
  noteId: string,
  input: LinkInput,
): Promise<LinkDto> {
  await loadNoteForChange(db, ctx, noteId)
  const [existing] = await db
    .select({ n: count() })
    .from(crmNoteLink)
    .where(eq(crmNoteLink.noteId, noteId))
  assertBelowLinkLimit(existing?.n ?? 0)
  const [row] = await db
    .insert(crmNoteLink)
    .values({
      organizationId: ctx.organization.id,
      noteId,
      title: input.title,
      url: input.url,
      createdBy: ctx.user.id,
    })
    .returning()
  return toLinkDto(row!, true)
}

export async function removeNoteLink(
  db: Tx,
  ctx: RequestContext,
  noteId: string,
  linkId: string,
): Promise<void> {
  await loadNoteForChange(db, ctx, noteId)
  const removed = await db
    .delete(crmNoteLink)
    .where(and(eq(crmNoteLink.id, linkId), eq(crmNoteLink.noteId, noteId)))
    .returning({ id: crmNoteLink.id })
  if (!removed.length) throw notFound('link_not_found')
}
