import { and, asc, count, eq, isNull, ne, sql } from 'drizzle-orm'
import type * as Y from 'yjs'
import type { Tx } from '../../../core/server/db/client'
import { team, teamPhase, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import { countFilledFields, countNotes, normalizeContent } from '../../shared/content'
import { applyOperations, createDoc, encodeDoc, readContent } from '../../shared/doc'
import type { CanvasKind } from '../../shared/fields'
import { toBase64 } from '../../shared/protocol'
import type {
  CanvasBoardDto,
  CanvasOperation,
  CanvasOverviewRowDto,
  CanvasTeamDto,
} from '../../shared/schemas'
import { canvasBoard, canvasComment } from '../db/schema'
import { liveDocs } from './live'

/** Only the Business Model Canvas exists so far (Lean/VPC: backlog F5). */
const KIND: CanvasKind = 'business_model'

const boardColumns = {
  id: canvasBoard.id,
  teamId: canvasBoard.teamId,
  kind: canvasBoard.kind,
  content: canvasBoard.content,
  state: canvasBoard.state,
  noteCount: canvasBoard.noteCount,
  revision: canvasBoard.revision,
  updatedAt: canvasBoard.updatedAt,
  updatedByName: user.name,
}

type BoardRow = {
  id: string
  teamId: string
  kind: CanvasKind
  content: unknown
  state: Uint8Array
  noteCount: number
  revision: number
  updatedAt: Date
  updatedByName: string | null
}

function toDto(row: BoardRow): CanvasBoardDto {
  return {
    id: row.id,
    teamId: row.teamId,
    kind: row.kind,
    content: normalizeContent(row.content),
    state: toBase64(row.state),
    noteCount: row.noteCount,
    revision: row.revision,
    updatedAt: row.updatedAt.toISOString(),
    updatedByName: row.updatedByName,
  }
}

export async function loadDto(db: Tx, boardId: string): Promise<CanvasBoardDto> {
  const [row] = await db
    .select(boardColumns)
    .from(canvasBoard)
    .leftJoin(user, eq(user.id, canvasBoard.updatedBy))
    .where(eq(canvasBoard.id, boardId))
  if (!row) throw notFound('canvas_not_found')
  return toDto(row)
}

export interface BoardRef {
  id: string
  teamId: string
  organizationId: string
}

/**
 * Loads a board under row level security and checks `action` against its
 * team: unknown or foreign-tenant boards → 404, another team → 403.
 */
export async function requireBoard(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
  action: string,
): Promise<BoardRef> {
  const [row] = await db
    .select({
      id: canvasBoard.id,
      teamId: canvasBoard.teamId,
      organizationId: canvasBoard.organizationId,
    })
    .from(canvasBoard)
    .where(eq(canvasBoard.id, boardId))
  if (!row) throw notFound('canvas_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row
}

/**
 * Loads the stored document with a row lock and merges the live document of
 * an open realtime session, so nothing typed in the browser is overwritten.
 */
export async function lockDoc(db: Tx, boardId: string): Promise<Y.Doc> {
  const [row] = await db
    .select({ state: canvasBoard.state })
    .from(canvasBoard)
    .where(eq(canvasBoard.id, boardId))
    .for('update')
  if (!row) throw notFound('canvas_not_found')
  const doc = createDoc(row.state)
  liveDocs.mergeInto(boardId, doc)
  return doc
}

/** Writes the document and its JSON view; call inside the transaction of `lockDoc`. */
export async function saveDoc(
  db: Tx,
  boardId: string,
  doc: Y.Doc,
  userId: string | null,
): Promise<void> {
  const content = readContent(doc)
  await db
    .update(canvasBoard)
    .set({
      state: encodeDoc(doc),
      content,
      noteCount: countNotes(content),
      revision: sql`${canvasBoard.revision} + 1`,
      updatedBy: userId,
    })
    .where(eq(canvasBoard.id, boardId))
}

export async function getTeamCanvas(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<CanvasTeamDto> {
  const found = await requireTeamAccess(db, ctx, teamId, 'canvas.board.read')
  const [row] = await db
    .select(boardColumns)
    .from(canvasBoard)
    .leftJoin(user, eq(user.id, canvasBoard.updatedBy))
    .where(and(eq(canvasBoard.teamId, teamId), eq(canvasBoard.kind, KIND)))
  return { team: { id: found.id, name: found.name }, board: row ? toDto(row) : null }
}

/** Creates the team's canvas; idempotent when two people click at the same time. */
export async function createBoard(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<CanvasBoardDto> {
  await requireTeamAccess(db, ctx, teamId, 'canvas.board.edit')
  const doc = createDoc()
  await db
    .insert(canvasBoard)
    .values({
      organizationId: ctx.organization.id,
      teamId,
      kind: KIND,
      state: encodeDoc(doc),
      content: readContent(doc),
      updatedBy: ctx.user.id,
    })
    .onConflictDoNothing({ target: [canvasBoard.teamId, canvasBoard.kind] })
  const [row] = await db
    .select({ id: canvasBoard.id })
    .from(canvasBoard)
    .where(and(eq(canvasBoard.teamId, teamId), eq(canvasBoard.kind, KIND)))
  return loadDto(db, row!.id)
}

export interface OperationsResult {
  board: CanvasBoardDto
  /** Full state after the change, for open realtime sessions (`null`: nothing changed). */
  state: Uint8Array | null
}

/**
 * Applies operations sent over HTTP (without a realtime connection, and the
 * path the integration tests use). Realtime edits arrive as Yjs updates in
 * server/services/rooms.ts instead.
 */
export async function applyBoardOperations(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
  operations: readonly CanvasOperation[],
): Promise<OperationsResult> {
  await requireBoard(db, ctx, boardId, 'canvas.board.edit')
  const doc = await lockDoc(db, boardId)
  const changed = applyOperations(doc, operations)
  if (changed === 0) return { board: await loadDto(db, boardId), state: null }
  await saveDoc(db, boardId, doc, ctx.user.id)
  return { board: await loadDto(db, boardId), state: encodeDoc(doc) }
}

export async function getBoard(
  db: Tx,
  ctx: RequestContext,
  boardId: string,
): Promise<CanvasBoardDto> {
  await requireBoard(db, ctx, boardId, 'canvas.board.read')
  return loadDto(db, boardId)
}

/** Teams the caller may see with the state of their canvas (overview of the advisory team). */
export async function listBoards(db: Tx, ctx: RequestContext): Promise<CanvasOverviewRowDto[]> {
  const scope = ctx.teamScope('canvas.board.read')
  const open = db
    .select({ boardId: canvasComment.boardId, total: count().as('total') })
    .from(canvasComment)
    .where(isNull(canvasComment.resolvedAt))
    .groupBy(canvasComment.boardId)
    .as('open_comments')
  const rows = await db
    .select({
      teamId: team.id,
      teamName: team.name,
      phaseName: teamPhase.name,
      boardId: canvasBoard.id,
      content: canvasBoard.content,
      noteCount: canvasBoard.noteCount,
      updatedAt: canvasBoard.updatedAt,
      openComments: open.total,
    })
    .from(team)
    .leftJoin(teamPhase, eq(teamPhase.id, team.phaseId))
    .leftJoin(canvasBoard, and(eq(canvasBoard.teamId, team.id), eq(canvasBoard.kind, KIND)))
    .leftJoin(open, eq(open.boardId, canvasBoard.id))
    .where(and(teamCondition(scope, team.id), ne(team.status, 'archived')))
    .orderBy(asc(team.name), asc(team.id))
  return rows.map((row) => ({
    teamId: row.teamId,
    teamName: row.teamName,
    phaseName: row.phaseName,
    boardId: row.boardId,
    noteCount: row.noteCount ?? 0,
    filledFields: row.content ? countFilledFields(normalizeContent(row.content)) : 0,
    updatedAt: row.updatedAt?.toISOString() ?? null,
    openComments: Number(row.openComments ?? 0),
  }))
}
