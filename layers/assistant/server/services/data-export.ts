import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, count, eq, inArray } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess, labelOf } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { CONSENT_AREAS, SHARE_AUDIENCES } from '../../shared/data-policy'
import {
  aiAuditLog,
  aiConversation,
  aiConversationShare,
  aiMessage,
  aiTeamConsent,
} from '../db/schema'

/**
 * What the assistant contributes to the subject access and the team package
 * (ADR 0021): the person's conversations – without contents, because they are
 * private even towards admins, who create the access; the person reads them in
 * the assistant –, the audit log of their AI requests (no contents) and
 * consent changes; for a team its consent. Never conversations in a team package.
 * Texts in the language of the caller (M7).
 */
const messages = localized({ de, en })

const nameOf = (entries: Record<string, { name: string }>) => {
  const names = Object.fromEntries(Object.entries(entries).map(([key, v]) => [key, v.name]))
  return (code: string) => labelOf(names, code)
}

async function subjectTables(db: Tx, userId: string, locale: Locale): Promise<ExportTable[]> {
  const a = messages(locale).assistant
  const text = a.export
  const dataClassName = nameOf(a.dataClass)
  const areaName = nameOf(a.consent.area)
  const conversations = await db
    .select({
      id: aiConversation.id,
      teamName: team.name,
      createdAt: aiConversation.createdAt,
      updatedAt: aiConversation.updatedAt,
      messages: count(aiMessage.id),
    })
    .from(aiConversation)
    .leftJoin(aiMessage, eq(aiMessage.conversationId, aiConversation.id))
    .leftJoin(team, eq(team.id, aiConversation.teamId))
    .where(eq(aiConversation.userId, userId))
    .groupBy(aiConversation.id, team.name)
    .orderBy(asc(aiConversation.createdAt), asc(aiConversation.id))
  const shares = conversations.length
    ? await db
        .select({
          conversationId: aiConversationShare.conversationId,
          audience: aiConversationShare.audience,
        })
        .from(aiConversationShare)
        .where(
          inArray(
            aiConversationShare.conversationId,
            conversations.map((row) => row.id),
          ),
        )
    : []
  const sharedWith = (conversationId: string) =>
    SHARE_AUDIENCES.filter((audience) =>
      shares.some(
        (share) => share.conversationId === conversationId && share.audience === audience,
      ),
    )
      .map((audience) => m.audience[audience])
      .join(', ')
  const requests = await db
    .select()
    .from(aiAuditLog)
    .where(eq(aiAuditLog.userId, userId))
    .orderBy(asc(aiAuditLog.createdAt), asc(aiAuditLog.id))
  const consents = await db
    .select({ consent: aiTeamConsent, teamName: team.name })
    .from(aiTeamConsent)
    .innerJoin(team, eq(team.id, aiTeamConsent.teamId))
    .where(eq(aiTeamConsent.updatedBy, userId))
    .orderBy(asc(team.name), asc(aiTeamConsent.area), asc(aiTeamConsent.id))

  const m = text.conversations
  const r = text.requests
  const c = text.consents
  return [
    {
      id: 'assistant.conversations',
      title: m.title,
      columns: [
        { key: 'team', label: m.team },
        { key: 'startedAt', label: m.startedAt, type: 'datetime' },
        { key: 'lastActivity', label: m.lastActivity, type: 'datetime' },
        { key: 'messages', label: m.messages, type: 'number' },
        { key: 'sharedWith', label: m.sharedWith },
        { key: 'contents', label: m.contents },
      ],
      rows: conversations.map((row) => ({
        team: row.teamName,
        startedAt: row.createdAt.toISOString(),
        lastActivity: row.updatedAt.toISOString(),
        messages: row.messages,
        sharedWith: sharedWith(row.id),
        contents: m.contentsValue,
      })),
    },
    {
      id: 'assistant.requests',
      title: r.title,
      columns: [
        { key: 'createdAt', label: r.createdAt, type: 'datetime' },
        { key: 'purpose', label: r.purpose },
        { key: 'provider', label: r.provider },
        { key: 'external', label: r.external, type: 'boolean' },
        { key: 'dataClasses', label: r.dataClasses },
        { key: 'blocked', label: r.blocked },
        { key: 'pseudonymized', label: r.pseudonymized, type: 'boolean' },
        { key: 'consentWaived', label: r.consentWaived, type: 'boolean' },
        { key: 'status', label: r.status },
        { key: 'inputTokens', label: r.inputTokens, type: 'number' },
        { key: 'outputTokens', label: r.outputTokens, type: 'number' },
      ],
      rows: requests.map((row) => ({
        createdAt: row.createdAt.toISOString(),
        purpose: labelOf(a.audit.purposes, row.purpose),
        provider: `${labelOf(a.provider.name, row.providerId)} (${row.model})`,
        external: row.external,
        dataClasses: row.dataClasses.map(dataClassName).join(', '),
        blocked: row.blockedDataClasses.map(dataClassName).join(', '),
        pseudonymized: row.pseudonymized,
        consentWaived: row.consentWaived,
        status: a.audit.statuses[row.status],
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
      })),
    },
    {
      id: 'assistant.consents',
      title: c.titleChanged,
      columns: [
        { key: 'team', label: c.team },
        { key: 'area', label: c.area },
        { key: 'allowed', label: c.allowed, type: 'boolean' },
        { key: 'updatedAt', label: c.updatedAt, type: 'datetime' },
      ],
      rows: consents.map(({ consent, teamName }) => ({
        team: teamName,
        area: areaName(consent.area),
        allowed: consent.allowed,
        updatedAt: consent.updatedAt.toISOString(),
      })),
    },
  ]
}

export const assistantExportSource: ExportSource = {
  id: 'assistant',
  moduleId: 'assistant',
  auditLabels: { de: de.audit.actions, en: en.audit.actions },
  subjectColumns: ['ai_conversation.user_id', 'ai_audit_log.user_id', 'ai_team_consent.updated_by'],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    return { tables: await subjectTables(db, subject.userId, ctx.locale) }
  },
  async team(db, ctx, teamId) {
    if (!ctx.can('assistant.consent.read', { teamId })) return { tables: [] }
    const editor = alias(user, 'editor')
    const rows = await db
      .select({ consent: aiTeamConsent, editorName: editor.name })
      .from(aiTeamConsent)
      .leftJoin(editor, eq(editor.id, aiTeamConsent.updatedBy))
      .where(eq(aiTeamConsent.teamId, teamId))
    const stored = new Map(rows.map((row) => [row.consent.area, row]))
    const a = messages(ctx.locale).assistant
    const areaName = nameOf(a.consent.area)
    const c = a.export.consents
    return {
      tables: [
        {
          id: 'assistant.consents',
          title: c.title,
          columns: [
            { key: 'area', label: c.area },
            { key: 'allowed', label: c.allowed, type: 'boolean' },
            { key: 'updatedBy', label: c.updatedBy },
            { key: 'updatedAt', label: c.updatedAt, type: 'datetime' },
          ],
          // Every area, also those the team never touched (= not allowed).
          rows: CONSENT_AREAS.map((area) => {
            const row = stored.get(area)
            return {
              area: areaName(area),
              allowed: row?.consent.allowed ?? false,
              updatedBy: row?.editorName ?? null,
              updatedAt: row?.consent.updatedAt.toISOString() ?? null,
            }
          }),
        },
      ],
    }
  },
}
