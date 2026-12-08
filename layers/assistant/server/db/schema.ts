// Relative imports on purpose: drizzle-kit loads this file and does not resolve the #layers alias.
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
import { createdAt, id, tenantIsolation, updatedAt } from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'
import type { StoredSource } from '../../shared/types'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })

/** Which provider an organization uses. API keys never live here – only in the environment. */
export const aiSettings = pgTable(
  'ai_settings',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => organization.id, { onDelete: 'cascade' }),
    providerId: text('provider_id').notNull(),
    /** Semantic search: `mock`, `local`, `mistral`, `none`; NULL = platform default (ADR 0016). */
    embeddingProviderId: text('embedding_provider_id'),
    /** Replace names and contact data before external calls (H10); on by default. */
    pseudonymize: boolean('pseudonymize').notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [tenantIsolation('ai_settings', t.organizationId)],
)

/** Release matrix: which data class may be sent to which provider. */
export const aiDataPolicy = pgTable(
  'ai_data_policy',
  {
    id: id(),
    organizationId: organizationRef(),
    providerId: text('provider_id').notNull(),
    dataClass: text('data_class').notNull(),
    allowed: boolean('allowed').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('ai_data_policy_unique').on(t.organizationId, t.providerId, t.dataClass),
    tenantIsolation('ai_data_policy', t.organizationId),
  ],
)

/** Opt-in of a founding team: which of its own areas the assistant may use. */
export const aiTeamConsent = pgTable(
  'ai_team_consent',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    area: text('area').notNull(),
    allowed: boolean('allowed').notNull(),
    updatedBy: uuid('updated_by').references(() => user.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('ai_team_consent_unique').on(t.teamId, t.area),
    tenantIsolation('ai_team_consent', t.organizationId),
  ],
)

/** Conversations are private to the user who started them. */
export const aiConversation = pgTable(
  'ai_conversation',
  {
    id: id(),
    organizationId: organizationRef(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ai_conversation_user_idx').on(t.userId, t.updatedAt),
    tenantIsolation('ai_conversation', t.organizationId),
  ],
)

export const aiMessageRole = pgEnum('ai_message_role', ['user', 'assistant'])

export interface AiMessageMeta {
  escalation?: { reason: string; requestId: string | null }
  blockedClasses?: string[]
  /**
   * Who besides the owner may see all data the answer used (H18): `team`
   * and/or `advisory`. Missing on answers stored before H18.
   */
  visibleTo?: string[]
  /** Data was left out because the conversation is shared (H18). */
  limitedByShare?: boolean
  /** The user stopped the answer; `content` holds what was written until then. */
  cancelled?: boolean
  /** The model declined to answer. */
  refused?: boolean
}

export const aiMessage = pgTable(
  'ai_message',
  {
    id: id(),
    organizationId: organizationRef(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversation.id, { onDelete: 'cascade' }),
    role: aiMessageRole('role').notNull(),
    content: text('content').notNull(),
    sources: jsonb('sources').$type<StoredSource[]>().notNull().default([]),
    meta: jsonb('meta').$type<AiMessageMeta>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_message_conversation_idx').on(t.conversationId, t.createdAt),
    tenantIsolation('ai_message', t.organizationId),
  ],
)

export const aiShareAudience = pgEnum('ai_share_audience', ['team', 'advisory'])

/**
 * A conversation shared read-only (H18, ADR 0026): with the founding team it
 * is about (`team_id` = the conversation's team) or with the advisory team.
 * The share belongs to the conversation, not to a state of it – later
 * messages are shared too. Only the owner of the conversation shares.
 */
export const aiConversationShare = pgTable(
  'ai_conversation_share',
  {
    id: id(),
    organizationId: organizationRef(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversation.id, { onDelete: 'cascade' }),
    audience: aiShareAudience('audience').notNull(),
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('ai_conversation_share_unique').on(t.conversationId, t.audience),
    index('ai_conversation_share_team_idx').on(t.teamId),
    tenantIsolation('ai_conversation_share', t.organizationId),
  ],
)

export const aiAuditStatus = pgEnum('ai_audit_status', ['ok', 'error', 'refused', 'cancelled'])

/**
 * One row per request to a model: who, which provider, which data classes
 * and records were in the context. Never contains prompts or answers.
 */
export const aiAuditLog = pgTable(
  'ai_audit_log',
  {
    id: id(),
    organizationId: organizationRef(),
    userId: uuid('user_id').references(() => user.id, { onDelete: 'set null' }),
    purpose: text('purpose').notNull(),
    providerId: text('provider_id').notNull(),
    model: text('model').notNull(),
    external: boolean('external').notNull(),
    dataClasses: text('data_classes').array().notNull(),
    blockedDataClasses: text('blocked_data_classes').array().notNull(),
    /** `{ type, id }` of every record that was part of the context. */
    recordRefs: jsonb('record_refs')
      .$type<Array<{ type: string; id: string }>>()
      .notNull()
      .default([]),
    promptId: text('prompt_id').notNull(),
    promptVersion: integer('prompt_version').notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    durationMs: integer('duration_ms').notNull(),
    status: aiAuditStatus('status').notNull(),
    escalated: boolean('escalated').notNull().default(false),
    /** Names and contact data were replaced by placeholders before the call (H10). */
    pseudonymized: boolean('pseudonymized').notNull().default(false),
    /** Team data went to a local model for the advisory team without the team's opt-in (O4). */
    consentWaived: boolean('consent_waived').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_audit_log_org_created_idx').on(t.organizationId, t.createdAt),
    tenantIsolation('ai_audit_log', t.organizationId),
  ],
)
