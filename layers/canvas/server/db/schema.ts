import {
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
// Relative imports: this file is also loaded by drizzle-kit and tsx scripts,
// which do not know the `#layers` alias.
import {
  createdAt,
  id,
  tenantIsolation,
  timestamptz,
  updatedAt,
} from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'
import type { CanvasContent } from '../../shared/content'

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
})

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const canvasKind = pgEnum('canvas_kind', ['business_model', 'lean', 'value_proposition'])

/**
 * One canvas per team and template. `state` (Yjs document) is the source of
 * truth; `content` is the same data as plain JSON, written on every save, so
 * lists, versions and the AI assistant never have to decode Yjs.
 */
export const canvasBoard = pgTable(
  'canvas_board',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    kind: canvasKind('kind').notNull().default('business_model'),
    state: bytea('state').notNull(),
    content: jsonb('content').$type<CanvasContent>().notNull(),
    noteCount: integer('note_count').notNull().default(0),
    revision: integer('revision').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    updatedBy: userRef('updated_by'),
  },
  (t) => [
    uniqueIndex('canvas_board_team_kind_idx').on(t.teamId, t.kind),
    tenantIsolation('canvas_board', t.organizationId),
  ],
)

export const canvasVersionSource = pgEnum('canvas_version_source', ['manual', 'before_restore'])

/**
 * Named snapshot of a board (plain JSON). `before_restore` versions are
 * written automatically, so restoring an older version never loses work.
 */
export const canvasVersion = pgTable(
  'canvas_version',
  {
    id: id(),
    organizationId: organizationRef(),
    boardId: uuid('board_id')
      .notNull()
      .references(() => canvasBoard.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    source: canvasVersionSource('source').notNull().default('manual'),
    snapshot: jsonb('snapshot').$type<CanvasContent>().notNull(),
    noteCount: integer('note_count').notNull().default(0),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
  },
  (t) => [
    index('canvas_version_board_idx').on(t.boardId, t.createdAt),
    tenantIsolation('canvas_version', t.organizationId),
  ],
)

/** Comment of the advisory team on one field of a board. */
export const canvasComment = pgTable(
  'canvas_comment',
  {
    id: id(),
    organizationId: organizationRef(),
    boardId: uuid('board_id')
      .notNull()
      .references(() => canvasBoard.id, { onDelete: 'cascade' }),
    /** Field key of the template, e.g. `value_propositions`. */
    field: text('field').notNull(),
    body: text('body').notNull(),
    authorId: userRef('author_id'),
    createdAt: createdAt(),
    resolvedAt: timestamptz('resolved_at'),
    resolvedBy: userRef('resolved_by'),
  },
  (t) => [
    index('canvas_comment_board_idx').on(t.boardId, t.createdAt),
    tenantIsolation('canvas_comment', t.organizationId),
  ],
)
