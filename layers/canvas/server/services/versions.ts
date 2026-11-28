import { desc, eq } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { notFound } from '../../../core/shared/errors'
import { countNotes, normalizeContent } from '../../shared/content'
import { encodeDoc, readContent, replaceContent } from '../../shared/doc'
import type { CanvasVersionDetailDto, CanvasVersionDto } from '../../shared/schemas'
import { canvasBoard, canvasVersion } from '../db/schema'
import type { OperationsResult } from './boards'
import { loadDto, lockDoc, requireBoard, saveDoc } from './boards'

/**
 * Named snapshots of a board. Saving and restoring belong to the team
 * (`canvas.board.edit`); everyone who may read the board may read them.
 */

const versionColumns = {
  id: canvasVersion.id,
  boardId: canvasVersion.boardId,
  name: canvasVersion.name,
  source: canvasVersion.source,
  noteCount: canvasVersion.noteCount,
  createdAt: canvasVersion.createdAt,
  createdByName: user.name,
}

function toDto(row: {
  id: string
  boardId: string
  name: string
  source: CanvasVersionDto['source']
  noteCount: number
  createdAt: Date
  createdByName: string | null
}): CanvasVersionDto {
  return { ...row, createdAt: row.createdAt.toISOString() }
}

export async function listVersions(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
): Promise<CanvasVersionDto[]> {
  await requireBoard(db, ctx, boardId, 'canvas.board.read')
  const rows = await db
    .select(versionColumns)
    .from(canvasVersion)
    .leftJoin(user, eq(user.id, canvasVersion.createdBy))
    .where(eq(canvasVersion.boardId, boardId))
    .orderBy(desc(canvasVersion.createdAt), desc(canvasVersion.id))
    .limit(200)
  return rows.map(toDto)
}

/** Saves the current state – including unsaved realtime changes – as a named version. */
export async function createVersion(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
  name: string,
): Promise<CanvasVersionDto> {
  await requireBoard(db, ctx, boardId, 'canvas.board.edit')
  const content = readContent(await lockDoc(db, boardId))
  const [row] = await db
    .insert(canvasVersion)
    .values({
      organizationId: ctx.organization.id,
      boardId,
      name,
      snapshot: content,
      noteCount: countNotes(content),
      createdBy: ctx.user.id,
    })
    .returning({ id: canvasVersion.id })
  return toDto({
    id: row!.id,
    boardId,
    name,
    source: 'manual',
    noteCount: countNotes(content),
    createdAt: new Date(),
    createdByName: ctx.user.name,
  })
}

/** Loads a version under row level security and checks `action` against the board's team. */
async function requireVersion(db: Tx, ctx: RequestContext, versionId: string, action: string) {
  const [row] = await db
    .select({
      ...versionColumns,
      snapshot: canvasVersion.snapshot,
      teamId: canvasBoard.teamId,
    })
    .from(canvasVersion)
    .innerJoin(canvasBoard, eq(canvasBoard.id, canvasVersion.boardId))
    .leftJoin(user, eq(user.id, canvasVersion.createdBy))
    .where(eq(canvasVersion.id, versionId))
  if (!row) throw notFound('canvas_version_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row
}

export async function getVersion(
  db: Tx,
  ctx: RequestContext,
  versionId: string,
): Promise<CanvasVersionDetailDto> {
  const {
    snapshot,
    teamId: _teamId,
    ...row
  } = await requireVersion(db, ctx, versionId, 'canvas.board.read')
  return { ...toDto(row), content: normalizeContent(snapshot) }
}

export interface RestoreResult extends OperationsResult {
  /** The automatic version with the state before the restore. */
  backup: CanvasVersionDto
}

/**
 * Makes a version the current state again. The state before is saved as a
 * `before_restore` version first, so a restore can always be undone.
 */
export async function restoreVersion(
  db: Tx,
  ctx: RequestContext,
  versionId: string,
): Promise<RestoreResult> {
  const version = await requireVersion(db, ctx, versionId, 'canvas.board.edit')
  const doc = await lockDoc(db, version.boardId)
  const current = readContent(doc)
  const [backup] = await db
    .insert(canvasVersion)
    .values({
      organizationId: ctx.organization.id,
      boardId: version.boardId,
      name: version.name,
      source: 'before_restore',
      snapshot: current,
      noteCount: countNotes(current),
      createdBy: ctx.user.id,
    })
    .returning({ id: canvasVersion.id, createdAt: canvasVersion.createdAt })
  replaceContent(doc, normalizeContent(version.snapshot))
  await saveDoc(db, version.boardId, doc, ctx.user.id)
  return {
    board: await loadDto(db, version.boardId),
    state: encodeDoc(doc),
    backup: toDto({
      id: backup!.id,
      boardId: version.boardId,
      name: version.name,
      source: 'before_restore',
      noteCount: countNotes(current),
      createdAt: backup!.createdAt,
      createdByName: ctx.user.name,
    }),
  }
}
