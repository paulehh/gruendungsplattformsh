import { and, asc, desc, eq } from 'drizzle-orm'
import type { Database, Tx } from '#layers/core/server/db/client'
import { withTenant } from '#layers/core/server/db/client'
import { team, user } from '#layers/core/server/db/schema'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import { requireTeamAccess } from '#layers/core/server/services/teams'
import { DomainError, notFound } from '#layers/core/shared/errors'
import { ForbiddenError } from '#layers/core/shared/policy'
import { createConsultationRequest } from '#layers/crm/server/services/consultations'
import { retrieveForQuestion } from '#layers/knowledge/server/services/search'
import type { z } from 'zod'
import type { ContextItem, DataClass, ShareAudience } from '../../shared/data-policy'
import { ADVISORY_ONLY, commonAudiences, EVERYONE, visibleToAll } from '../../shared/data-policy'
import type { Escalation, EscalationReason } from '../../shared/escalation'
import { detectEscalation, ESCALATION_REASONS } from '../../shared/escalation'
import type {
  chatRequestSchema,
  ChatMessageDto,
  ChatResponseDto,
  ConversationDetailDto,
  ConversationDto,
  SourceDto,
} from '../../shared/types'
import { toSourceDto } from '../../shared/types'
import { aiConversation, aiMessage } from '../db/schema'
import { ESCALATION_SUMMARY_LABELS, teamAdvisorPrompt } from '../prompts/team-advisor'
import type { AiMessage, AiProvider } from '../providers/types'
import type { EmbeddingProvider } from '../providers/embeddings'
import { runAi } from './ai'
import { loadTeamContext } from './context-sources'
import { isRecipient, shareableAudiences, sharesOf } from './conversation-shares'
import { embedQuery } from './embeddings'
import { searchAiSources, sourceKey } from './search-sources'

type MessageRow = typeof aiMessage.$inferSelect

const HISTORY_LIMIT = 10
const MAX_SOURCES = 4
/** Hits per search source of another module (e.g. funding calls of the news). */
const MAX_SEARCH_HITS = 3
/** Retrieval hits below this relevance are noise for OR-combined queries. */
const MIN_SOURCE_SCORE = 0.05

function toMessageDto(row: MessageRow): ChatMessageDto {
  const reason = row.meta.escalation?.reason
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    sources: row.sources.map(toSourceDto),
    escalation:
      reason && (ESCALATION_REASONS as readonly string[]).includes(reason)
        ? {
            reason: reason as EscalationReason,
            requestCreated: Boolean(row.meta.escalation?.requestId),
          }
        : null,
    blockedClasses: (row.meta.blockedClasses ?? []) as DataClass[],
    status: row.meta.cancelled ? 'cancelled' : row.meta.refused ? 'refused' : 'complete',
    limitedByShare: row.meta.limitedByShare ?? false,
    createdAt: row.createdAt.toISOString(),
  }
}

/**
 * The user's own conversations. Conversations are private unless their owner
 * shares them (H18, see `conversation-shares.ts`).
 */
export async function listConversations(db: Tx, ctx: RequestContext): Promise<ConversationDto[]> {
  const rows = await db
    .select()
    .from(aiConversation)
    .where(eq(aiConversation.userId, ctx.user.id))
    .orderBy(desc(aiConversation.updatedAt), desc(aiConversation.id))
    .limit(30)
  const shares = await sharesOf(
    db,
    rows.map((row) => row.id),
  )
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    teamId: row.teamId,
    updatedAt: row.updatedAt.toISOString(),
    sharedWith: shares.get(row.id) ?? [],
  }))
}

async function loadOwnConversation(db: Tx, ctx: RequestContext, conversationId: string) {
  const [row] = await db
    .select()
    .from(aiConversation)
    .where(and(eq(aiConversation.id, conversationId), eq(aiConversation.userId, ctx.user.id)))
  if (!row) throw notFound('conversation_not_found')
  return row
}

/** An own conversation, or one shared with the viewer (read only). Anything else: 404. */
export async function getConversation(
  db: Tx,
  ctx: RequestContext,
  conversationId: string,
): Promise<ConversationDetailDto> {
  const [row] = await db
    .select({ conversation: aiConversation, ownerName: user.name, teamName: team.name })
    .from(aiConversation)
    .innerJoin(user, eq(user.id, aiConversation.userId))
    .leftJoin(team, eq(team.id, aiConversation.teamId))
    .where(eq(aiConversation.id, conversationId))
  if (!row) throw notFound('conversation_not_found')
  const conversation = row.conversation
  const sharedWith = (await sharesOf(db, [conversationId])).get(conversationId) ?? []
  const own = conversation.userId === ctx.user.id
  if (!own && !isRecipient(ctx, conversation, sharedWith)) {
    throw notFound('conversation_not_found')
  }
  const messages = await db
    .select()
    .from(aiMessage)
    .where(eq(aiMessage.conversationId, conversationId))
    .orderBy(asc(aiMessage.createdAt), asc(aiMessage.id))
  return {
    conversation: {
      id: conversation.id,
      title: conversation.title,
      teamId: conversation.teamId,
      teamName: row.teamName,
      updatedAt: conversation.updatedAt.toISOString(),
      sharedWith,
    },
    messages: messages.map(toMessageDto),
    owner: own ? null : { name: row.ownerName },
    shareable: own ? await shareableAudiences(db, ctx, conversation) : [],
  }
}

function renderContext(allowed: ContextItem[]): {
  block: string
  sources: ContextItem[]
  teamFacts: ContextItem[]
} {
  const sources = allowed.filter((item) => item.dataClass === 'knowledge')
  const teamFacts = allowed.filter((item) => item.dataClass !== 'knowledge')
  const parts: string[] = []
  sources.forEach((item, index) => parts.push(`[${index + 1}] ${item.title}\n${item.text}`))
  if (teamFacts.length)
    parts.push(
      `Zum Vorhaben:\n${teamFacts.map((item) => `- ${item.title}: ${item.text}`).join('\n')}`,
    )
  return { block: parts.join('\n\n'), sources, teamFacts }
}

export interface ChatOptions {
  /** Test seam: provider to use instead of the organization's. */
  provider?: AiProvider
  /** Test seam: embedding provider for the hybrid retrieval. */
  embedder?: EmbeddingProvider
  /** Streaming: called once the question is stored, before the model is asked. */
  onStart?: (start: { conversationId: string; user: ChatMessageDto }) => void
  /** Streaming: called with each piece of the answer as it is written. */
  onText?: (delta: string) => void
  /**
   * Stops the answer (the user cancelled or went away). What was written until
   * then is stored as the answer, marked as cancelled.
   */
  signal?: AbortSignal
}

/**
 * One chat turn: retrieval over the knowledge base, team context from the
 * registered sources, policy-filtered model call, escalation to the advisory
 * team when the assistant reaches its limits.
 */
export async function chat(
  db: Database,
  ctx: RequestContext,
  env: Env,
  input: z.output<typeof chatRequestSchema>,
  options: ChatOptions = {},
): Promise<ChatResponseDto> {
  ctx.authorize('assistant.chat.use')
  const isFounder = ctx.actor.role === 'founder'
  const useKnowledge = ctx.isModuleEnabled('knowledge') && ctx.canAccess('knowledge.article.read')

  // --- 0. Vector of the question for the hybrid retrieval (a model call: no transaction) ---
  const queryVector = useKnowledge
    ? await embedQuery(db, ctx, env, input.message, options.embedder).catch(() => null)
    : null

  // --- 1. Prepare: conversation, user message, history, candidate context ------------------
  const prepared = await withTenant(db, ctx.scope, async (tx) => {
    const existing = input.conversationId
      ? await loadOwnConversation(tx, ctx, input.conversationId)
      : null
    // H18: while the conversation is shared, only data all recipients may see is used.
    const sharedWith: ShareAudience[] = existing
      ? ((await sharesOf(tx, [existing.id])).get(existing.id) ?? [])
      : []
    // Founders always talk about their own team – one that has the assistant
    // (M15); advisors may pick any team.
    const ownTeams = ctx.teamsWithModule('assistant')
    const teamId =
      existing?.teamId ?? input.teamId ?? (isFounder ? (ownTeams[0]?.id ?? null) : null)
    if (teamId) await requireTeamAccess(tx, ctx, teamId, 'core.team.read')
    if (teamId && isFounder && !ownTeams.some((entry) => entry.id === teamId)) {
      throw new ForbiddenError('assistant.chat.use')
    }

    const conversation =
      existing ??
      (
        await tx
          .insert(aiConversation)
          .values({
            organizationId: ctx.organization.id,
            userId: ctx.user.id,
            teamId,
            title: input.message.slice(0, 80),
          })
          .returning()
      )[0]!

    const history = (
      await tx
        .select()
        .from(aiMessage)
        .where(eq(aiMessage.conversationId, conversation.id))
        .orderBy(desc(aiMessage.createdAt))
        .limit(HISTORY_LIMIT)
    ).reverse()

    const [userMessage] = await tx
      .insert(aiMessage)
      .values({
        organizationId: ctx.organization.id,
        conversationId: conversation.id,
        role: 'user',
        content: input.message,
      })
      .returning()

    const hits = useKnowledge
      ? await retrieveForQuestion(tx, ctx, {
          question: input.message,
          limit: MAX_SOURCES,
          minScore: MIN_SOURCE_SCORE,
          queryVector,
        })
      : []
    const knowledge: ContextItem[] = hits.map((hit) => ({
      dataClass: 'knowledge',
      ref: { type: 'knowledge_article', id: hit.articleId },
      title: hit.title,
      text: hit.excerpt,
      visibleTo: hit.audience === 'all' ? EVERYONE : ADVISORY_ONLY,
    }))
    const found = await searchAiSources(tx, ctx, {
      question: input.message,
      teamId,
      limit: MAX_SEARCH_HITS,
    })
    const teamContext = teamId ? await loadTeamContext(tx, ctx, teamId) : []
    const links = new Map(
      hits.map((hit) => [`knowledge_article:${hit.articleId}`, `/wissen/${hit.slug}`]),
    )
    for (const [key, href] of found.links) links.set(key, href)
    const candidates = [...knowledge, ...found.items]
    const forRecipients = (items: ContextItem[]) =>
      sharedWith.length ? items.filter((item) => visibleToAll(item, sharedWith)) : items
    const shownKnowledge = forRecipients(candidates)
    const shownTeamContext = forRecipients(teamContext)
    return {
      conversation,
      history,
      userMessage: userMessage!,
      knowledge: shownKnowledge,
      teamContext: shownTeamContext,
      limitedByShare:
        shownKnowledge.length < candidates.length || shownTeamContext.length < teamContext.length,
      teamId,
      links,
    }
  })
  options.onStart?.({
    conversationId: prepared.conversation.id,
    user: toMessageDto(prepared.userMessage),
  })

  // --- 2. Escalation: decided by rules, before and independent of the model ---------------
  let escalation: Escalation | null = null
  let requestId: string | null = null
  if (isFounder && prepared.teamId) {
    escalation = detectEscalation({
      message: input.message,
      previousUserMessages: prepared.history
        .filter((row) => row.role === 'user')
        .map((row) => row.content),
      sourcesFound: prepared.knowledge.length,
      previousAnswersWithoutSources: prepared.history.filter(
        (row) => row.role === 'assistant' && row.sources.length === 0,
      ).length,
    })
    const alreadyEscalated = prepared.history.some(
      (row) => row.meta.escalation?.reason === escalation?.reason,
    )
    if (escalation && !alreadyEscalated && ctx.isModuleEnabled('crm')) {
      const reason = escalation.reason
      const created = await withTenant(db, ctx.scope, (tx) =>
        createConsultationRequest(tx, ctx, {
          teamId: prepared.teamId!,
          source: 'assistant',
          reason,
          summary: `Vom KI-Assistenten weitergeleitet. ${ESCALATION_SUMMARY_LABELS[reason] ?? ''}\n\nAnliegen: ${input.message.slice(0, 600)}`,
        }),
      )
      requestId = created.id
    }
  }

  // --- 3. Model call through the policy-checked gateway --------------------------------------
  let text = ''
  let partial = ''
  let refused = false
  let cancelled = false
  // What passed the policy – known from `build`, so also after a cancel.
  let sent: ContextItem[] = []
  let blockedClasses: DataClass[] = []
  const onText = options.onText
  try {
    const result = await runAi(db, ctx, env, {
      purpose: 'chat',
      prompt: teamAdvisorPrompt,
      context: [...prepared.knowledge, ...prepared.teamContext],
      escalated: Boolean(escalation),
      provider: options.provider,
      maxTokens: 1500,
      signal: options.signal,
      onText: onText
        ? (delta) => {
            partial += delta
            onText(delta)
          }
        : undefined,
      build: (allowed) => {
        sent = allowed
        const rendered = renderContext(allowed)
        // Only the role, never the name: the model needs the perspective, not the person.
        const asker = `<fragende_person>${isFounder ? 'Gründer:in' : ctx.actor.role === 'admin' ? 'Administrator:in der Gründungsberatung' : 'Berater:in der Gründungsberatung'}</fragende_person>\n\n`
        const messages: AiMessage[] = [
          ...prepared.history.map((row) => ({ role: row.role, content: row.content })),
          {
            role: 'user',
            content: rendered.block
              ? `${asker}<kontext>\n${rendered.block}\n</kontext>\n\nFrage: ${input.message}`
              : `${asker}<kontext>\n(keine passenden Quellen gefunden)\n</kontext>\n\nFrage: ${input.message}`,
          },
        ]
        return {
          messages,
          hint: {
            kind: 'chat',
            sources: rendered.sources.map((item) => ({ title: item.title, excerpt: item.text })),
            teamFacts: rendered.teamFacts.map((item) => `${item.title}: ${item.text}`),
          },
        }
      },
    })
    refused = result.refused
    text = refused ? '' : result.text
    blockedClasses = result.blockedClasses
  } catch (error) {
    if (error instanceof DomainError && error.code === 'ai_cancelled') {
      cancelled = true
      text = partial
    } else if (error instanceof DomainError && escalation) {
      // The model is down but the matter was handed over: the user still gets that answer.
      sent = []
    } else {
      throw error
    }
  }
  const sources: SourceDto[] = sent
    .filter((item) => item.dataClass === 'knowledge')
    .map((item) => {
      const key = sourceKey(item.ref)
      const href = prepared.links.get(key) ?? ''
      return { key, title: item.title, href, external: /^https?:\/\//.test(href) }
    })

  // --- 4. Store the answer -----------------------------------------------------------------
  const assistantMessage = await withTenant(db, ctx.scope, async (tx) => {
    const [row] = await tx
      .insert(aiMessage)
      .values({
        organizationId: ctx.organization.id,
        conversationId: prepared.conversation.id,
        role: 'assistant',
        content: text,
        sources,
        meta: {
          ...(escalation ? { escalation: { reason: escalation.reason, requestId } } : {}),
          ...(blockedClasses.length ? { blockedClasses } : {}),
          // H18: who may see everything this answer used – decides whether it can be shared.
          visibleTo: commonAudiences(sent),
          ...(prepared.limitedByShare ? { limitedByShare: true } : {}),
          ...(cancelled ? { cancelled } : {}),
          ...(refused ? { refused } : {}),
        },
      })
      .returning()
    await tx
      .update(aiConversation)
      .set({ updatedAt: new Date() })
      .where(eq(aiConversation.id, prepared.conversation.id))
    return row!
  })

  return {
    conversationId: prepared.conversation.id,
    user: toMessageDto(prepared.userMessage),
    assistant: toMessageDto(assistantMessage),
  }
}
