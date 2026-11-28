import type { SQL } from 'drizzle-orm'
import { asc, eq } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { notFound } from '../../../core/shared/errors'
import { isFieldKey } from '../../shared/fields'
import type { CanvasCommentDto, commentCreateSchema } from '../../shared/schemas'
import { canvasBoard, canvasComment } from '../db/schema'
import { requireBoard } from './boards'

/**
 * Comments of the advisory team on single fields. The team reads them and
 * may mark them as done; writing and deleting is for the advisory team.
 */

const author = alias(user, 'author')
const resolver = alias(user, 'resolver')

async function loadComments(db: Tx, where: SQL): Promise<CanvasCommentDto[]> {
  const rows = await db
    .select({
      id: canvasComment.id,
      boardId: canvasComment.boardId,
      field: canvasComment.field,
      body: canvasComment.body,
      authorId: canvasComment.authorId,
      authorName: author.name,
      createdAt: canvasComment.createdAt,
      resolvedAt: canvasComment.resolvedAt,
      resolvedByName: resolver.name,
    })
    .from(canvasComment)
    .leftJoin(author, eq(author.id, canvasComment.authorId))
    .leftJoin(resolver, eq(resolver.id, canvasComment.resolvedBy))
    .where(where)
    .orderBy(asc(canvasComment.createdAt), asc(canvasComment.id))
    .limit(500)
  return rows.flatMap((row) =>
    // A field that no longer exists in the template is not shown.
    isFieldKey(row.field)
      ? [
          {
            ...row,
            field: row.field,
            createdAt: row.createdAt.toISOString(),
            resolvedAt: row.resolvedAt?.toISOString() ?? null,
          },
        ]
      : [],
  )
}

export async function listComments(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
): Promise<CanvasCommentDto[]> {
  await requireBoard(db, ctx, boardId, 'canvas.comment.read')
  return loadComments(db, eq(canvasComment.boardId, boardId))
}

export async function createComment(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
  input: z.output<typeof commentCreateSchema>,
): Promise<CanvasCommentDto> {
  await requireBoard(db, ctx, boardId, 'canvas.comment.manage')
  const [row] = await db
    .insert(canvasComment)
    .values({
      organizationId: ctx.organization.id,
      boardId,
      field: input.field,
      body: input.body,
      authorId: ctx.user.id,
    })
    .returning({ id: canvasComment.id })
  const [created] = await loadComments(db, eq(canvasComment.id, row!.id))
  return created!
}

/** Loads a comment under row level security; 404 also for people who may not read comments. */
async function requireComment(db: Tx, ctx: RequestContext, commentId: string) {
  const [row] = await db
    .select({ id: canvasComment.id, boardId: canvasComment.boardId, teamId: canvasBoard.teamId })
    .from(canvasComment)
    .innerJoin(canvasBoard, eq(canvasBoard.id, canvasComment.boardId))
    .where(eq(canvasComment.id, commentId))
  if (!row || !ctx.canAccess('canvas.comment.read')) throw notFound('canvas_comment_not_found')
  return row
}

export async function setCommentResolved(
  db: Tx,
  ctx: RequestContext,
  commentId: string,
  resolved: boolean,
): Promise<CanvasCommentDto> {
  const comment = await requireComment(db, ctx, commentId)
  ctx.authorize('canvas.comment.resolve', { teamId: comment.teamId })
  await db
    .update(canvasComment)
    .set(
      resolved
        ? { resolvedAt: new Date(), resolvedBy: ctx.user.id }
        : { resolvedAt: null, resolvedBy: null },
    )
    .where(eq(canvasComment.id, commentId))
  const [updated] = await loadComments(db, eq(canvasComment.id, commentId))
  return updated!
}

/** Deletes a comment; returns the id of its board. */
export async function deleteComment(
  db: Tx,
  ctx: RequestContext,
  commentId: string,
): Promise<{ boardId: string }> {
  const comment = await requireComment(db, ctx, commentId)
  ctx.authorize('canvas.comment.manage', { teamId: comment.teamId })
  await db.delete(canvasComment).where(eq(canvasComment.id, comment.id))
  return { boardId: comment.boardId }
}
