import { and, desc, eq, inArray, ne, or } from 'drizzle-orm'
import type { Tx } from '#layers/core/server/db/client'
import { team, user } from '#layers/core/server/db/schema'
import { recordAudit } from '#layers/core/server/services/audit'
import type { RequestContext } from '#layers/core/server/services/context'
import { requireTeamAccess } from '#layers/core/server/services/teams'
import { conflict, notFound } from '#layers/core/shared/errors'
import { teamIdsForModule } from '#layers/core/shared/policy'
import type { ShareAudience } from '../../shared/data-policy'
import { legacyAudiences, SHARE_AUDIENCES } from '../../shared/data-policy'
import type { SharedConversationDto } from '../../shared/types'
import { aiConversation, aiConversationShare, aiMessage } from '../db/schema'

/**
 * Shared conversations (H18, ADR 0026). A share belongs to the conversation,
 * not to a state of it: recipients read it as it grows. Two rules keep it
 * inside the circle that may see the data anyway:
 *   - sharing checks every answer so far (`visibleTo` stored per answer),
 *   - while a share exists, the chat leaves out what the recipients may not
 *     see (see `chat`).
 * Only the owner shares, continues or revokes; recipients only read.
 */

type ConversationRow = typeof aiConversation.$inferSelect

const LIST_LIMIT = 30

/** Audiences per conversation, in the order of `SHARE_AUDIENCES`. */
export async function sharesOf(
  db: Tx,
  conversationIds: readonly string[],
): Promise<Map<string, ShareAudience[]>> {
  const result = new Map<string, ShareAudience[]>()
  if (conversationIds.length === 0) return result
  const rows = await db
    .select({
      conversationId: aiConversationShare.conversationId,
      audience: aiConversationShare.audience,
    })
    .from(aiConversationShare)
    .where(inArray(aiConversationShare.conversationId, [...conversationIds]))
  for (const id of conversationIds) {
    const audiences = rows.filter((row) => row.conversationId === id).map((row) => row.audience)
    result.set(
      id,
      SHARE_AUDIENCES.filter((audience) => audiences.includes(audience)),
    )
  }
  return result
}

/**
 * The team means its founders, the advisory team everyone else (advisors and
 * admins). A former founder who is now an advisor keeps no team access here.
 */
function belongsToTeam(ctx: RequestContext, teamId: string | null): boolean {
  return ctx.actor.role === 'founder' && teamId !== null && assistantTeamIds(ctx).includes(teamId)
}

/** Own teams that have the assistant (M15): only their founders read shared conversations. */
function assistantTeamIds(ctx: RequestContext): readonly string[] {
  return teamIdsForModule(ctx.actor, 'assistant')
}

/** Whether the viewer (not the owner) is among the recipients of the shares. */
export function isRecipient(
  ctx: RequestContext,
  conversation: Pick<ConversationRow, 'userId' | 'teamId'>,
  sharedWith: readonly ShareAudience[],
): boolean {
  if (conversation.userId === ctx.user.id) return false
  return sharedWith.some((audience) =>
    audience === 'advisory'
      ? ctx.actor.role !== 'founder'
      : belongsToTeam(ctx, conversation.teamId),
  )
}

/**
 * Audiences the owner can share the conversation with now: every answer so
 * far used only data they may see. Answers stored before H18 count as seen by
 * the owner's side only (`legacyAudiences`).
 */
export async function shareableAudiences(
  db: Tx,
  ctx: RequestContext,
  conversation: Pick<ConversationRow, 'id' | 'teamId'>,
): Promise<ShareAudience[]> {
  const answers = await db
    .select({ meta: aiMessage.meta })
    .from(aiMessage)
    .where(and(eq(aiMessage.conversationId, conversation.id), eq(aiMessage.role, 'assistant')))
  const legacy = legacyAudiences(ctx.actor.role)
  return SHARE_AUDIENCES.filter((audience) => {
    if (audience === 'team' && !conversation.teamId) return false
    return answers.every((answer) =>
      ((answer.meta.visibleTo as ShareAudience[] | undefined) ?? legacy).includes(audience),
    )
  })
}

/**
 * Sets with whom the owner shares the conversation. New audiences are checked
 * against the answers so far (409 `conversation_not_shareable`); removing one
 * revokes the share at once. Each change is logged.
 */
export async function setConversationShares(
  db: Tx,
  ctx: RequestContext,
  conversationId: string,
  audiences: readonly ShareAudience[],
): Promise<ShareAudience[]> {
  ctx.authorize('assistant.conversation.share')
  const [conversation] = await db
    .select()
    .from(aiConversation)
    .where(and(eq(aiConversation.id, conversationId), eq(aiConversation.userId, ctx.user.id)))
  if (!conversation) throw notFound('conversation_not_found')

  const wanted = SHARE_AUDIENCES.filter((audience) => audiences.includes(audience))
  const current = (await sharesOf(db, [conversationId])).get(conversationId) ?? []
  const added = wanted.filter((audience) => !current.includes(audience))
  const removed = current.filter((audience) => !wanted.includes(audience))

  if (added.length) {
    // The owner must still belong to the circle of the team (a founder may have left it).
    if (added.includes('team') && conversation.teamId) {
      await requireTeamAccess(db, ctx, conversation.teamId, 'core.team.read')
    }
    const shareable = await shareableAudiences(db, ctx, conversation)
    if (added.some((audience) => !shareable.includes(audience))) {
      throw conflict('conversation_not_shareable')
    }
    await db.insert(aiConversationShare).values(
      added.map((audience) => ({
        organizationId: ctx.organization.id,
        conversationId,
        audience,
        teamId: audience === 'team' ? conversation.teamId : null,
      })),
    )
  }
  if (removed.length) {
    await db
      .delete(aiConversationShare)
      .where(
        and(
          eq(aiConversationShare.conversationId, conversationId),
          inArray(aiConversationShare.audience, removed),
        ),
      )
  }
  for (const [action, list] of [
    ['assistant.conversation.shared', added],
    ['assistant.conversation.unshared', removed],
  ] as const) {
    for (const audience of list) {
      await recordAudit(db, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action,
        entityType: 'ai_conversation',
        entityId: conversationId,
        meta: { audience, teamId: audience === 'team' ? conversation.teamId : null },
      })
    }
  }
  return wanted
}

/** Conversations others share with the viewer, most recently active first. */
export async function listSharedWithMe(
  db: Tx,
  ctx: RequestContext,
): Promise<SharedConversationDto[]> {
  ctx.authorize('assistant.chat.use')
  const conditions = [
    ctx.actor.role !== 'founder' ? eq(aiConversationShare.audience, 'advisory') : undefined,
    ctx.actor.role === 'founder' && assistantTeamIds(ctx).length
      ? and(
          eq(aiConversationShare.audience, 'team'),
          inArray(aiConversationShare.teamId, [...assistantTeamIds(ctx)]),
        )
      : undefined,
  ].filter((condition) => condition !== undefined)
  if (conditions.length === 0) return []

  const rows = await db
    .selectDistinct({
      id: aiConversation.id,
      title: aiConversation.title,
      teamId: aiConversation.teamId,
      updatedAt: aiConversation.updatedAt,
      ownerName: user.name,
      teamName: team.name,
    })
    .from(aiConversationShare)
    .innerJoin(aiConversation, eq(aiConversation.id, aiConversationShare.conversationId))
    .innerJoin(user, eq(user.id, aiConversation.userId))
    .leftJoin(team, eq(team.id, aiConversation.teamId))
    .where(and(or(...conditions), ne(aiConversation.userId, ctx.user.id)))
    .orderBy(desc(aiConversation.updatedAt), desc(aiConversation.id))
    .limit(LIST_LIMIT)
  const shares = await sharesOf(
    db,
    rows.map((row) => row.id),
  )
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    teamId: row.teamId,
    teamName: row.teamName,
    ownerName: row.ownerName,
    updatedAt: row.updatedAt.toISOString(),
    sharedWith: shares.get(row.id) ?? [],
  }))
}
