import { z } from 'zod'
import type { ConsentArea, DataClass, ProviderId } from './data-policy'
import { CONSENT_AREAS, DATA_CLASSES, PROVIDER_IDS } from './data-policy'
import type { EscalationReason } from './escalation'

export interface SourceDto {
  articleId: string
  slug: string
  title: string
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
  createdAt: string
}

export interface ConversationDto {
  id: string
  title: string
  teamId: string | null
  updatedAt: string
}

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
  /** providerId → data class → allowed */
  matrix: Record<ProviderId, Record<DataClass, boolean>>
}

export const settingsUpdateSchema = z.object({
  providerId: z.enum(PROVIDER_IDS),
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
  status: 'ok' | 'error' | 'refused'
  escalated: boolean
}
