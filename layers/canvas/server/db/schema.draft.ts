// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import { index, jsonb, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import {
  createdAt,
  id,
  tenantIsolation,
  timestamptz,
  updatedAt,
} from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const teamRef = () =>
  uuid('team_id')
    .notNull()
    .references(() => team.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const canvasKind = pgEnum('canvas_kind', ['business_model', 'lean', 'value_proposition'])

export const canvasBoard = pgTable(
  'canvas_board',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    kind: canvasKind('kind').notNull().default('business_model'),
    title: text('title').notNull(),
    /** Current content: field key → notes. With Yjs this becomes the persisted document state (bytea). */
    content: jsonb('content')
      .$type<Record<string, Array<{ id: string; text: string }>>>()
      .notNull()
      .default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('canvas_board_team_idx').on(t.teamId),
    tenantIsolation('canvas_board', t.organizationId),
  ],
)

/** Named snapshot of a board. */
export const canvasVersion = pgTable(
  'canvas_version',
  {
    id: id(),
    organizationId: organizationRef(),
    boardId: uuid('board_id')
      .notNull()
      .references(() => canvasBoard.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    snapshot: jsonb('snapshot')
      .$type<Record<string, Array<{ id: string; text: string }>>>()
      .notNull(),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
  },
  (t) => [tenantIsolation('canvas_version', t.organizationId)],
)

export const canvasComment = pgTable(
  'canvas_comment',
  {
    id: id(),
    organizationId: organizationRef(),
    boardId: uuid('board_id')
      .notNull()
      .references(() => canvasBoard.id, { onDelete: 'cascade' }),
    /** Canvas field the comment belongs to, e.g. `value_propositions`. */
    field: text('field').notNull(),
    body: text('body').notNull(),
    authorId: userRef('author_id'),
    resolvedAt: timestamptz('resolved_at'),
    createdAt: createdAt(),
  },
  (t) => [tenantIsolation('canvas_comment', t.organizationId)],
)
