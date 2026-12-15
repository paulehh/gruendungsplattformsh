import { inArray } from 'drizzle-orm'
import type { Database } from '#layers/core/server/db/client'
import { withTenant } from '#layers/core/server/db/client'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import { teamIdsWithModule } from '#layers/core/server/services/team-modules'
import { DomainError } from '#layers/core/shared/errors'
import type { Locale } from '#layers/core/shared/locale'
import type {
  ContextItem,
  DataClass,
  FilterResult,
  ProviderInfo,
  TeamConsent,
} from '../../shared/data-policy'
import { classesOf, filterContext, resolveMatrix, waivesConsent } from '../../shared/data-policy'
import { createPseudonymizer, PSEUDONYM_NOTE } from '../../shared/pseudonym'
import type { aiAuditStatus } from '../db/schema'
import { aiAuditLog, aiDataPolicy, aiSettings, aiTeamConsent } from '../db/schema'
import { answerLanguageNote } from '../prompts/language'
import { createProvider, resolveProviderId } from '../providers'
import type { AiMessage, AiProvider, AiRequest, AiResponse, MockHint } from '../providers/types'
import { AiProviderError } from '../providers/types'
import { loadKnownPeople } from './pseudonyms'

type AiAuditStatus = (typeof aiAuditStatus.enumValues)[number]

export interface PromptRef {
  id: string
  version: number
  text: string
}

export interface AiRunInput {
  /** What the request is for, e.g. `chat`, `readiness_suggestions` (audit log). */
  purpose: string
  prompt: PromptRef
  /** Everything that COULD be sent. The policy decides what actually is. */
  context: ContextItem[]
  /** Builds the messages from the context that passed the policy. */
  build: (allowed: ContextItem[]) => { messages: AiMessage[]; hint?: MockHint }
  maxTokens?: number
  escalated?: boolean
  /** Test seam: use this provider instead of the organization's. */
  provider?: AiProvider
  /**
   * Streams the answer: called with each piece of text as it is written.
   * Providers without streaming deliver the whole text as one piece.
   */
  onText?: (delta: string) => void
  /** Aborts the model call: `runAi` then throws `ai_cancelled` (audit status `cancelled`). */
  signal?: AbortSignal
  /**
   * Whether the context that passed the policy is worth a call. If not, no
   * model is asked and nothing is audited (`skipped`), e.g. a team briefing
   * without any released team data.
   */
  requires?: (allowed: ContextItem[]) => boolean
  /**
   * Language of the answer (M7). Default: the language of the person the
   * call acts for (`ctx.locale`). Texts kept for a whole organization pass
   * its default language instead.
   */
  locale?: Locale
}

export interface AiRunResult {
  text: string
  refused: boolean
  /** `requires` said no: the model was not called. */
  skipped: boolean
  provider: ProviderInfo
  allowed: ContextItem[]
  blocked: FilterResult['blocked']
  /** Team data used without the team's opt-in (local model, advisory team – O4). */
  waived: ContextItem[]
  blockedClasses: DataClass[]
}

/**
 * THE way to call a model. Nothing else in the code base talks to an AI
 * provider. Every call
 *   - acts for a concrete user (`ctx`),
 *   - filters the context by the organization's data class matrix and the
 *     teams' opt-in before anything leaves the application (the opt-in binds
 *     the advisory team only for external models – O4, ADR 0018; a team
 *     without the assistant has no opt-in in force – M15, ADR 0029),
 *   - replaces names and contact data with placeholders before an external
 *     call (if the organization keeps that on) and maps the answer back,
 *   - writes one audit log entry – also when the provider fails.
 */
export async function runAi(
  db: Database,
  ctx: RequestContext,
  env: Env,
  input: AiRunInput,
): Promise<AiRunResult> {
  const teamIds = [...new Set(input.context.flatMap((item) => (item.teamId ? [item.teamId] : [])))]

  const config = await withTenant(db, ctx.scope, async (tx) => {
    const [settings] = await tx
      .select({ providerId: aiSettings.providerId, pseudonymize: aiSettings.pseudonymize })
      .from(aiSettings)
    const policyRows = await tx
      .select({
        providerId: aiDataPolicy.providerId,
        dataClass: aiDataPolicy.dataClass,
        allowed: aiDataPolicy.allowed,
      })
      .from(aiDataPolicy)
    // A team that does not see the assistant cannot review or withdraw its
    // opt-in (M15): until the assistant is switched on again it counts as "no".
    const withAssistant = [...(await teamIdsWithModule(tx, 'assistant', teamIds))]
    const consentRows = withAssistant.length
      ? await tx
          .select({
            teamId: aiTeamConsent.teamId,
            area: aiTeamConsent.area,
            allowed: aiTeamConsent.allowed,
          })
          .from(aiTeamConsent)
          .where(inArray(aiTeamConsent.teamId, withAssistant))
      : []
    return {
      providerId: settings?.providerId ?? null,
      pseudonymize: settings?.pseudonymize ?? true,
      policyRows,
      consentRows,
    }
  })

  const provider = input.provider ?? createProvider(env, resolveProviderId(env, config.providerId))
  const matrix = resolveMatrix(provider.info, config.policyRows)
  const consent: TeamConsent = {}
  for (const row of config.consentRows) {
    consent[row.teamId] = { ...consent[row.teamId], [row.area]: row.allowed }
  }

  // O4 (ADR 0018): on the operator's own infrastructure the advisory team
  // works without the team's opt-in; it is recorded in the audit log.
  const { allowed, blocked, waived } = filterContext(input.context, matrix, consent, {
    waiveConsent: waivesConsent(provider.info, ctx.actor.role),
  })
  const blockedClasses = classesOf(blocked.map((entry) => entry.item))
  if (input.requires && !input.requires(allowed)) {
    return {
      text: '',
      refused: false,
      skipped: true,
      provider: provider.info,
      allowed,
      blocked,
      waived,
      blockedClasses,
    }
  }
  const built = input.build(allowed)

  // H10: before an external call, names and contact data become placeholders.
  // The mapping stays in this function; the answer is mapped back here.
  const pseudonyms =
    provider.info.external && config.pseudonymize
      ? createPseudonymizer(
          await withTenant(db, ctx.scope, (tx) => loadKnownPeople(tx, ctx.organization.id)),
        )
      : null
  const messages = pseudonyms
    ? built.messages.map((message) => ({
        ...message,
        content: pseudonyms.pseudonymize(message.content),
      }))
    : built.messages
  const pseudonymized = (pseudonyms?.count ?? 0) > 0

  const startedAt = Date.now()
  const audit = (
    status: AiAuditStatus,
    model: string,
    tokens: { input: number | null; output: number | null },
  ) =>
    withTenant(db, ctx.scope, (tx) =>
      tx.insert(aiAuditLog).values({
        organizationId: ctx.organization.id,
        userId: ctx.user.id,
        purpose: input.purpose,
        providerId: provider.info.id,
        model,
        external: provider.info.external,
        dataClasses: classesOf(allowed),
        blockedDataClasses: blockedClasses,
        recordRefs: allowed.map((item) => item.ref),
        promptId: input.prompt.id,
        promptVersion: input.prompt.version,
        inputTokens: tokens.input,
        outputTokens: tokens.output,
        durationMs: Date.now() - startedAt,
        status,
        escalated: input.escalated ?? false,
        pseudonymized,
        consentWaived: waived.length > 0,
      }),
    )

  const locale = input.locale ?? ctx.locale
  const request: AiRequest = {
    system: input.prompt.text + (pseudonymized ? PSEUDONYM_NOTE : '') + answerLanguageNote(locale),
    locale,
    messages,
    maxTokens: input.maxTokens,
    hint: built.hint,
  }
  // Streamed pieces are mapped back as well; an incomplete placeholder waits for its end.
  const streamed = pseudonyms && input.onText ? pseudonyms.stream(input.onText) : null
  const onText = streamed ? (delta: string) => streamed.push(delta) : input.onText
  try {
    if (input.signal?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
    const response = await call(provider, request, onText, input.signal)
    streamed?.flush()
    await audit(response.refused ? 'refused' : 'ok', response.model, {
      input: response.inputTokens,
      output: response.outputTokens,
    })
    return {
      text: pseudonyms ? pseudonyms.reidentify(response.text) : response.text,
      refused: response.refused,
      skipped: false,
      provider: provider.info,
      allowed,
      blocked,
      waived,
      blockedClasses,
    }
  } catch (error) {
    // What was written until a cancel reaches the caller completely.
    streamed?.flush()
    const cancelled = error instanceof AiProviderError && error.code === 'ai_cancelled'
    await audit(cancelled ? 'cancelled' : 'error', provider.info.model, {
      input: null,
      output: null,
    })
    if (error instanceof AiProviderError) {
      throw new DomainError(error.code, ERROR_STATUS[error.code])
    }
    throw error
  }
}

/** HTTP status per provider failure; 499 = the client went away (nginx convention). */
const ERROR_STATUS: Record<AiProviderError['code'], number> = {
  ai_unavailable: 502,
  ai_misconfigured: 502,
  ai_rate_limited: 429,
  ai_cancelled: 499,
}

async function call(
  provider: AiProvider,
  request: AiRequest,
  onText: ((delta: string) => void) | undefined,
  signal: AbortSignal | undefined,
): Promise<AiResponse> {
  if (!onText) return provider.generate(request)
  if (provider.stream) return provider.stream(request, { onText, signal })
  const response = await provider.generate(request)
  if (signal?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
  if (!response.refused && response.text) onText(response.text)
  return response
}
