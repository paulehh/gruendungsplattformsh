import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, eq, or } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { team } from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess, labelOf } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { FIELD_KEYS } from '../../shared/fields'
import { canvasBoard, canvasComment, canvasVersion } from '../db/schema'
import { getTeamCanvas } from './boards'
import { listComments } from './comments'
import { listVersions } from './versions'

/**
 * What the canvas contributes to the subject access and the team package
 * (ADR 0021): the notes of the board, versions and comments. Notes in the
 * live document carry no author, so the subject access lists the boards a
 * person edited last, the versions they saved and their comments. Texts in
 * the language of the caller (M7).
 */
const messages = localized({ de, en })

/** Title of a canvas field (`problem` → "Problem") in a language. */
function fieldTitles(locale: Locale) {
  const titles = Object.fromEntries(
    Object.entries(messages(locale).canvas.fields).map(([k, v]) => [k, v.title]),
  )
  return (key: string) => labelOf(titles, key)
}

async function subjectTables(db: Tx, userId: string, locale: Locale): Promise<ExportTable[]> {
  const text = messages(locale).canvas.export
  const fieldTitle = fieldTitles(locale)
  const boards = await db
    .select({ updatedAt: canvasBoard.updatedAt, teamName: team.name })
    .from(canvasBoard)
    .innerJoin(team, eq(team.id, canvasBoard.teamId))
    .where(eq(canvasBoard.updatedBy, userId))
    .orderBy(asc(team.name), asc(canvasBoard.id))
  const versions = await db
    .select({ version: canvasVersion, teamName: team.name })
    .from(canvasVersion)
    .innerJoin(canvasBoard, eq(canvasBoard.id, canvasVersion.boardId))
    .innerJoin(team, eq(team.id, canvasBoard.teamId))
    .where(eq(canvasVersion.createdBy, userId))
    .orderBy(asc(canvasVersion.createdAt), asc(canvasVersion.id))
  const comments = await db
    .select({ comment: canvasComment, teamName: team.name })
    .from(canvasComment)
    .innerJoin(canvasBoard, eq(canvasBoard.id, canvasComment.boardId))
    .innerJoin(team, eq(team.id, canvasBoard.teamId))
    .where(or(eq(canvasComment.authorId, userId), eq(canvasComment.resolvedBy, userId)))
    .orderBy(asc(canvasComment.createdAt), asc(canvasComment.id))

  const v = text.versions
  const k = text.comments
  return [
    {
      id: 'canvas.boards',
      title: text.board.title,
      columns: [
        { key: 'team', label: text.board.team },
        { key: 'updatedAt', label: text.board.updatedAt, type: 'datetime' },
      ],
      rows: boards.map((row) => ({ team: row.teamName, updatedAt: row.updatedAt.toISOString() })),
    },
    {
      id: 'canvas.versions',
      title: v.titleCreated,
      columns: [
        { key: 'team', label: v.team },
        { key: 'name', label: v.name },
        { key: 'source', label: v.source },
        { key: 'createdAt', label: v.createdAt, type: 'datetime' },
      ],
      rows: versions.map(({ version, teamName }) => ({
        team: teamName,
        name: version.name,
        source: v.sources[version.source],
        createdAt: version.createdAt.toISOString(),
      })),
    },
    {
      id: 'canvas.comments',
      title: k.titleAuthored,
      columns: [
        { key: 'team', label: k.team },
        { key: 'field', label: k.field },
        { key: 'body', label: k.body },
        { key: 'relation', label: k.relation },
        { key: 'createdAt', label: k.createdAt, type: 'datetime' },
        { key: 'resolvedAt', label: k.resolvedAt, type: 'datetime' },
      ],
      rows: comments.map(({ comment, teamName }) => {
        const authored = comment.authorId === userId
        const resolved = comment.resolvedBy === userId
        return {
          team: teamName,
          field: fieldTitle(comment.field),
          body: comment.body,
          relation:
            authored && resolved
              ? k.relations.both
              : authored
                ? k.relations.author
                : k.relations.resolver,
          createdAt: comment.createdAt.toISOString(),
          resolvedAt: comment.resolvedAt?.toISOString() ?? null,
        }
      }),
    },
  ]
}

export const canvasExportSource: ExportSource = {
  id: 'canvas',
  moduleId: 'canvas',
  subjectColumns: [
    'canvas_board.updated_by',
    'canvas_version.created_by',
    'canvas_comment.author_id',
    'canvas_comment.resolved_by',
  ],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    return { tables: await subjectTables(db, subject.userId, ctx.locale) }
  },
  async team(db, ctx, teamId) {
    if (!ctx.can('canvas.board.read', { teamId })) return { tables: [] }
    const { board } = await getTeamCanvas(db, ctx, teamId)
    if (!board) return { tables: [] }
    const text = messages(ctx.locale).canvas.export
    const fieldTitle = fieldTitles(ctx.locale)
    const n = text.notes
    const v = text.versions
    const k = text.comments
    const tables: ExportTable[] = [
      {
        id: 'canvas.notes',
        title: n.title,
        columns: [
          { key: 'field', label: n.field },
          { key: 'position', label: n.position, type: 'number' },
          { key: 'text', label: n.text },
        ],
        rows: FIELD_KEYS.flatMap((field) =>
          board.content[field].map((note, index) => ({
            field: fieldTitle(field),
            position: index + 1,
            text: note.text,
          })),
        ),
      },
    ]
    const versions = await listVersions(db, ctx, board.id)
    tables.push({
      id: 'canvas.versions',
      title: v.title,
      columns: [
        { key: 'name', label: v.name },
        { key: 'source', label: v.source },
        { key: 'noteCount', label: v.noteCount, type: 'number' },
        { key: 'createdBy', label: v.createdBy },
        { key: 'createdAt', label: v.createdAt, type: 'datetime' },
      ],
      rows: [...versions].reverse().map((version) => ({
        name: version.name,
        source: v.sources[version.source],
        noteCount: version.noteCount,
        createdBy: version.createdByName,
        createdAt: version.createdAt,
      })),
    })
    if (ctx.can('canvas.comment.read', { teamId })) {
      const comments = await listComments(db, ctx, board.id)
      tables.push({
        id: 'canvas.comments',
        title: k.title,
        columns: [
          { key: 'field', label: k.field },
          { key: 'body', label: k.body },
          { key: 'author', label: k.author },
          { key: 'createdAt', label: k.createdAt, type: 'datetime' },
          { key: 'resolvedAt', label: k.resolvedAt, type: 'datetime' },
          { key: 'resolvedBy', label: k.resolvedBy },
        ],
        rows: comments.map((comment) => ({
          field: fieldTitle(comment.field),
          body: comment.body,
          author: comment.authorName,
          createdAt: comment.createdAt,
          resolvedAt: comment.resolvedAt,
          resolvedBy: comment.resolvedByName,
        })),
      })
    }
    return { tables }
  },
}
