import { z } from 'zod'
import type {
  ConsentArea,
  DataClass,
  EmbeddingChoice,
  EmbeddingProviderId,
  ProviderId,
  ShareAudience,
} from './data-policy'
import {
  CONSENT_AREAS,
  DATA_CLASSES,
  EMBEDDING_OFF,
  EMBEDDING_PROVIDER_IDS,
  PROVIDER_IDS,
  SHARE_AUDIENCES,
} from './data-policy'
import type { EscalationReason } from './escalation'

/**
 * A source cited under an answer: an article of the knowledge base or a hit
 * of a search source of another module (e.g. a funding call of the news).
 */
export interface SourceDto {
  /** Stable key of the record, e.g. `knowledge_article:<id>` or `news_item:<id>`. */
  key: string
  title: string
  /** Path inside the platform (`/wissen/…`) or an external `https:` address. */
  href: string
  external: boolean
}

/** How answers stored their sources before search sources existed (knowledge only). */
export interface LegacySourceDto {
  articleId: string
  slug: string
  title: string
}

export type StoredSource = SourceDto | LegacySourceDto

export function toSourceDto(source: StoredSource): SourceDto {
  if ('key' in source) return source
  return {
    key: `knowledge_article:${source.articleId}`,
    title: source.title,
    href: `/wissen/${source.slug}`,
    external: false,
  }
}

export interface ChatMessageDto {
  id: string
  role: 'user' | 'assistant'
  content: string
  sources: SourceDto[]
  /** Set when this answer handed the matter over to the advisory team. */
  escalation: { reason: EscalationReason; requestCreated: boolean } | null
  /** Data classes that were available but not used because of policy or missing opt-in. */
  blockedClasses: DataClass[]
  /** `cancelled`: stopped by the user (partial text); `refused`: the model declined. */
  status: 'complete' | 'cancelled' | 'refused'
  /** The conversation was shared: data the recipients may not see was left out (H18). */
  limitedByShare: boolean
  createdAt: string
}

/** What the briefing of a team may draw on (H7), shown before it is created. */
export interface BriefingInfoDto {
  teamId: string
  provider: { id: ProviderId; external: boolean }
  matrix: Record<DataClass, boolean>
  consent: Record<ConsentArea, boolean>
  /** The model runs on the operator's infrastructure: the team's opt-in does not bind the advisory team (O4). */
  waivesConsent: boolean
}

export interface TeamBriefingDto {
  text: string
  /** `no_data`: the team has released nothing the model may receive – no model was asked. */
  status: 'complete' | 'cancelled' | 'refused' | 'no_data'
  usedClasses: DataClass[]
  /** Classes the organization does not release to this model. */
  blockedClasses: DataClass[]
  /** Areas left out because the team has not released them. */
  withheldAreas: ConsentArea[]
  /** Areas used without the team's opt-in (local model – O4). */
  waivedAreas: ConsentArea[]
  createdAt: string
}

export interface ConversationDto {
  id: string
  title: string
  teamId: string | null
  updatedAt: string
  /** With whom the owner shares the conversation (H18). */
  sharedWith: ShareAudience[]
}

/** A conversation someone else shares with the viewer – read only (H18). */
export interface SharedConversationDto extends ConversationDto {
  ownerName: string
  teamName: string | null
}

export interface ConversationDetailDto {
  conversation: ConversationDto & { teamName: string | null }
  messages: ChatMessageDto[]
  /** Set when the viewer is not the owner: the conversation is shared with them, read only. */
  owner: { name: string } | null
  /**
   * Owner only: audiences the conversation can be shared with now – every
   * answer so far used only data they may see (ADR 0026).
   */
  shareable: ShareAudience[]
}

export const shareUpdateSchema = z.object({
  audiences: z.array(z.enum(SHARE_AUDIENCES)).max(SHARE_AUDIENCES.length),
})

export const chatRequestSchema = z.object({
  conversationId: z.uuid().nullable().default(null),
  teamId: z.uuid().nullable().default(null),
  message: z.string().trim().min(1).max(4000),
})

export interface ChatResponseDto {
  conversationId: string
  user: ChatMessageDto
  assistant: ChatMessageDto
}

/** What the user is told about where their data goes. */
export interface AssistantStatusDto {
  provider: { id: ProviderId; model: string; external: boolean }
  /** Names and contact data are replaced before they reach an external model (H10). */
  pseudonymize: boolean
  /** Provider that embeds the question for the semantic search; `null` = off. */
  embedding: { id: EmbeddingProviderId; external: boolean } | null
  matrix: Record<DataClass, boolean>
  teams: Array<{ id: string; name: string; consent: Record<ConsentArea, boolean> }>
}

/** Partial on purpose: only the areas that are sent are changed. */
export const consentUpdateSchema = z.object({
  areas: z.partialRecord(z.enum(CONSENT_AREAS), z.boolean()),
})

export interface AiSettingsDto {
  providerId: ProviderId
  providers: Array<{ id: ProviderId; model: string; external: boolean; configured: boolean }>
  /** Names and contact data become placeholders before external calls (H10). */
  pseudonymize: boolean
  /** providerId → data class → allowed */
  matrix: Record<ProviderId, Record<DataClass, boolean>>
  /** Semantic search (ADR 0016). */
  embedding: {
    choice: EmbeddingChoice
    providers: Array<{
      id: EmbeddingProviderId
      model: string
      external: boolean
      configured: boolean
    }>
    /** Chunks of the knowledge base and how many have a vector of the current model. */
    coverage: { total: number; embedded: number } | null
    /** Whether this instance runs background jobs (indexing needs them). */
    jobsRunning: boolean
  }
}

export const settingsUpdateSchema = z.object({
  providerId: z.enum(PROVIDER_IDS),
  embeddingProviderId: z.enum([...EMBEDDING_PROVIDER_IDS, EMBEDDING_OFF]).optional(),
  pseudonymize: z.boolean().optional(),
  matrix: z.partialRecord(z.enum(PROVIDER_IDS), z.partialRecord(z.enum(DATA_CLASSES), z.boolean())),
})

export interface AiAuditEntryDto {
  id: string
  createdAt: string
  userName: string | null
  purpose: string
  providerId: string
  model: string
  external: boolean
  dataClasses: string[]
  blockedDataClasses: string[]
  recordCount: number
  inputTokens: number | null
  outputTokens: number | null
  durationMs: number
  status: 'ok' | 'error' | 'refused' | 'cancelled'
  escalated: boolean
  pseudonymized: boolean
  consentWaived: boolean
}
