import { inArray } from 'drizzle-orm'
import type { Database } from '#layers/core/server/db/client'
import { withTenant } from '#layers/core/server/db/client'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import { DomainError } from '#layers/core/shared/errors'
import type {
  ContextItem,
  DataClass,
  FilterResult,
  ProviderInfo,
  TeamConsent,
} from '../../shared/data-policy'
import { classesOf, filterContext, resolveMatrix } from '../../shared/data-policy'
import { aiAuditLog, aiDataPolicy, aiSettings, aiTeamConsent } from '../db/schema'
import { createProvider, resolveProviderId } from '../providers'
import type { AiMessage, AiProvider, MockHint } from '../providers/types'
import { AiProviderError } from '../providers/types'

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
}

export interface AiRunResult {
  text: string
  refused: boolean
  provider: ProviderInfo
  allowed: ContextItem[]
  blocked: FilterResult['blocked']
  blockedClasses: DataClass[]
}

/**
 * THE way to call a model. Nothing else in the code base talks to an AI
 * provider. Every call
 *   - acts for a concrete user (`ctx`),
 *   - filters the context by the organization's data class matrix and the
 *     teams' opt-in before anything leaves the application,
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
    const [settings] = await tx.select({ providerId: aiSettings.providerId }).from(aiSettings)
    const policyRows = await tx
      .select({
        providerId: aiDataPolicy.providerId,
        dataClass: aiDataPolicy.dataClass,
        allowed: aiDataPolicy.allowed,
      })
      .from(aiDataPolicy)
    const consentRows = teamIds.length
      ? await tx
          .select({
            teamId: aiTeamConsent.teamId,
            area: aiTeamConsent.area,
            allowed: aiTeamConsent.allowed,
          })
          .from(aiTeamConsent)
          .where(inArray(aiTeamConsent.teamId, teamIds))
      : []
    return { providerId: settings?.providerId ?? null, policyRows, consentRows }
  })

  const provider = input.provider ?? createProvider(env, resolveProviderId(env, config.providerId))
  const matrix = resolveMatrix(provider.info, config.policyRows)
  const consent: TeamConsent = {}
  for (const row of config.consentRows) {
    consent[row.teamId] = { ...consent[row.teamId], [row.area]: row.allowed }
  }

  const { allowed, blocked } = filterContext(input.context, matrix, consent)
  const blockedClasses = classesOf(blocked.map((entry) => entry.item))
  const { messages, hint } = input.build(allowed)

  const startedAt = Date.now()
  const audit = (
    status: 'ok' | 'error' | 'refused',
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
      }),
    )

  try {
    const response = await provider.generate({
      system: input.prompt.text,
      messages,
      maxTokens: input.maxTokens,
      hint,
    })
    await audit(response.refused ? 'refused' : 'ok', response.model, {
      input: response.inputTokens,
      output: response.outputTokens,
    })
    return {
      text: response.text,
      refused: response.refused,
      provider: provider.info,
      allowed,
      blocked,
      blockedClasses,
    }
  } catch (error) {
    await audit('error', provider.info.model, { input: null, output: null })
    if (error instanceof AiProviderError) {
      throw new DomainError(error.code, error.code === 'ai_rate_limited' ? 429 : 502)
    }
    throw error
  }
}
