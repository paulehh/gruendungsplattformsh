// Relative imports on purpose: drizzle-kit loads this file and does not resolve the #layers alias.
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import {
  createdAt,
  id,
  tenantIsolation,
  timestamptz,
  updatedAt,
} from '../../../core/server/db/helpers'
import { organization, task, team, user } from '../../../core/server/db/schema'
import type { SuggestionSourceRef } from '../../shared/types'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })

/** Readiness model of an organization (dimensions × levels), editable per organization. */
export const readinessModel = pgTable(
  'readiness_model',
  {
    id: id(),
    organizationId: organizationRef(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Exactly one active model per organization.
    uniqueIndex('readiness_model_active_unique')
      .on(t.organizationId)
      .where(sql`${t.isActive}`),
    tenantIsolation('readiness_model', t.organizationId),
  ],
)

export const readinessDimension = pgTable(
  'readiness_dimension',
  {
    id: id(),
    organizationId: organizationRef(),
    modelId: uuid('model_id')
      .notNull()
      .references(() => readinessModel.id, { onDelete: 'cascade' }),
    /** Stable key, also used by the knowledge base to link articles. */
    key: text('key').notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull(),
    description: text('description').notNull().default(''),
    position: integer('position').notNull(),
  },
  (t) => [
    uniqueIndex('readiness_dimension_key_unique').on(t.modelId, t.key),
    tenantIsolation('readiness_dimension', t.organizationId),
  ],
)

export const readinessLevel = pgTable(
  'readiness_level',
  {
    id: id(),
    organizationId: organizationRef(),
    dimensionId: uuid('dimension_id')
      .notNull()
      .references(() => readinessDimension.id, { onDelete: 'cascade' }),
    level: integer('level').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** What has to be true to have reached this level. */
    criteria: jsonb('criteria').$type<string[]>().notNull().default([]),
  },
  (t) => [
    uniqueIndex('readiness_level_unique').on(t.dimensionId, t.level),
    tenantIsolation('readiness_level', t.organizationId),
  ],
)

export const readinessRoundStatus = pgEnum('readiness_round_status', ['open', 'closed'])
export const readinessAssessmentKind = pgEnum('readiness_assessment_kind', ['self', 'external'])
export const readinessAssessmentStatus = pgEnum('readiness_assessment_status', [
  'draft',
  'submitted',
])

/** One assessment round of a team: a self and an external assessment that are compared. */
export const readinessRound = pgTable(
  'readiness_round',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    modelId: uuid('model_id')
      .notNull()
      .references(() => readinessModel.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    status: readinessRoundStatus('status').notNull().default('open'),
    startedBy: uuid('started_by').references(() => user.id, { onDelete: 'set null' }),
    startedAt: timestamptz('started_at').notNull().defaultNow(),
    closedAt: timestamptz('closed_at'),
  },
  (t) => [
    index('readiness_round_team_idx').on(t.teamId, t.startedAt),
    // At most one open round per team.
    uniqueIndex('readiness_round_open_unique')
      .on(t.teamId)
      .where(sql`${t.status} = 'open'`),
    tenantIsolation('readiness_round', t.organizationId),
  ],
)

export const readinessAssessment = pgTable(
  'readiness_assessment',
  {
    id: id(),
    organizationId: organizationRef(),
    roundId: uuid('round_id')
      .notNull()
      .references(() => readinessRound.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    kind: readinessAssessmentKind('kind').notNull(),
    status: readinessAssessmentStatus('status').notNull().default('draft'),
    assessorId: uuid('assessor_id').references(() => user.id, { onDelete: 'set null' }),
    submittedAt: timestamptz('submitted_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('readiness_assessment_round_kind_unique').on(t.roundId, t.kind),
    tenantIsolation('readiness_assessment', t.organizationId),
  ],
)

export const readinessRating = pgTable(
  'readiness_rating',
  {
    id: id(),
    organizationId: organizationRef(),
    assessmentId: uuid('assessment_id')
      .notNull()
      .references(() => readinessAssessment.id, { onDelete: 'cascade' }),
    dimensionId: uuid('dimension_id')
      .notNull()
      .references(() => readinessDimension.id, { onDelete: 'cascade' }),
    level: integer('level'),
    rationale: text('rationale').notNull().default(''),
    evidence: text('evidence').notNull().default(''),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('readiness_rating_unique').on(t.assessmentId, t.dimensionId),
    tenantIsolation('readiness_rating', t.organizationId),
  ],
)

export const readinessSuggestionSource = pgEnum('readiness_suggestion_source', [
  'rule',
  'ai',
  'manual',
])
export const readinessSuggestionStatus = pgEnum('readiness_suggestion_status', [
  'proposed',
  'approved',
  'rejected',
  'converted',
])

/** Proposed measure to reach the next level; reviewed by the advisory team. */
export const readinessSuggestion = pgTable(
  'readiness_suggestion',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    roundId: uuid('round_id')
      .notNull()
      .references(() => readinessRound.id, { onDelete: 'cascade' }),
    dimensionId: uuid('dimension_id')
      .notNull()
      .references(() => readinessDimension.id, { onDelete: 'cascade' }),
    targetLevel: integer('target_level').notNull(),
    source: readinessSuggestionSource('source').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** Knowledge base articles the suggestion is based on. */
    sources: jsonb('sources').$type<SuggestionSourceRef[]>().notNull().default([]),
    status: readinessSuggestionStatus('status').notNull().default('proposed'),
    taskId: uuid('task_id').references(() => task.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('readiness_suggestion_team_idx').on(t.teamId, t.roundId),
    tenantIsolation('readiness_suggestion', t.organizationId),
  ],
)
