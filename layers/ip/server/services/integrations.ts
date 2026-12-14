import type { AiContextSource } from '../../../assistant/server/services/context-sources'
import type { CalendarSource } from '../../../crm/server/services/calendar-sources'
import type { DigestSource } from '../../../crm/server/services/digest'
import type { DimensionHintSource } from '../../../readiness/server/services/dimension-hints'
import { and, count, gte, max } from 'drizzle-orm'
import { teamCondition } from '../../../core/server/services/teams'
import { localized } from '../../../core/shared/locale'
import { todayKey } from '../../../core/shared/time'
import { ipRight } from '../db/schema'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { listDeadlinesInRange, listUpcomingDeadlines } from './deadlines'
import { fill } from './reminder-mail'
import { listTeamRights, teamStatusSummary } from './rights'

const texts = localized({ de, en })

/**
 * Where industrial property rights show up outside their own pages – each
 * time through the extension point of the other module and with the
 * caller's own rights. Registered by `server/plugins/integrations.ts`.
 */

/** CRM calendar and personal iCal feed: the deadlines. */
export const ipCalendarSource: CalendarSource = {
  id: 'ip.deadlines',
  moduleId: 'ip',
  async list(db, ctx, range) {
    if (!ctx.canAccess('ip.right.read')) return []
    const deadlines = await listDeadlinesInRange(db, ctx, range)
    return deadlines.map((deadline) => ({
      id: `ip-deadline-${deadline.id}`,
      sourceId: 'ip.deadlines',
      date: deadline.dueDate,
      title: deadline.title,
      labelKey: 'ip.calendar.entry',
      // The iCal feed is read without the app: in the language of its owner (M7).
      feedSummary: fill(texts(ctx.locale).ip.calendar.feedSummary, {
        title: deadline.title,
        team: deadline.teamName,
      }),
      icon: 'gavel',
      teamId: deadline.teamId,
      teamName: deadline.teamName,
      to: `/schutzrechte/${deadline.teamId}/${deadline.rightId}`,
      done: deadline.done,
    }))
  },
}

/** Readiness comparison: a hint next to the dimension "ip". */
export const ipDimensionHintSource: DimensionHintSource = {
  id: 'ip.status',
  moduleId: 'ip',
  async load(db, ctx, teamId) {
    if (!ctx.can('ip.right.read', { teamId })) return []
    const summary = await teamStatusSummary(db, ctx, teamId)
    return [
      {
        id: 'ip.status',
        dimensionKey: 'ip',
        textKey: 'ip.readinessHint.summary',
        params: { n: summary.total, active: summary.active },
        count: summary.total,
        ...(summary.nextDeadline
          ? {
              detailKey: 'ip.readinessHint.nextDeadline',
              detailParams: {
                date: summary.nextDeadline.dueDate,
                title: summary.nextDeadline.title,
              },
              dayParams: ['date'],
            }
          : {}),
        to: `/schutzrechte/${teamId}`,
        linkKey: 'ip.readinessHint.link',
        icon: 'gavel',
      },
    ]
  },
}

// The assistant's context stays German like its prompts; it answers in the person's language.
const kinds = de.ip.kinds
const statuses = de.ip.statuses

/**
 * AI assistant: rights and deadlines as data class `ip_confidential` – only
 * with the team's opt-in for the area "ip".
 */
export const ipAiContextSource: AiContextSource = {
  id: 'ip.rights',
  moduleId: 'ip',
  area: 'ip',
  dataClass: 'ip_confidential',
  // Rights and deadlines are seen by the team and the advisory team alike.
  visibleTo: ['team', 'advisory'],
  async load(db, ctx, teamId) {
    if (!ctx.can('ip.right.read', { teamId })) return []
    const { rights } = await listTeamRights(db, ctx, teamId)
    const deadlines = await listUpcomingDeadlines(
      db,
      ctx,
      { teamId, days: 365, limit: 10 },
      todayKey(),
    )
    return [
      ...rights.slice(0, 10).map((right) => ({
        ref: { type: 'ip_right', id: right.id },
        title: `${kinds[right.kind]}: ${right.title}`,
        text: [
          `Status: ${statuses[right.status]}`,
          right.office && `Amt: ${right.office}`,
          right.filingDate && `Anmeldetag: ${right.filingDate}`,
        ]
          .filter(Boolean)
          .join('; '),
      })),
      ...deadlines.map((deadline) => ({
        ref: { type: 'ip_deadline', id: deadline.id },
        title: 'Frist bei einem Schutzrecht',
        text: `${deadline.title} (${kinds[deadline.rightKind]} „${deadline.rightTitle}“), fällig ${deadline.dueDate}`,
      })),
    ]
  },
}

/**
 * Weekly digest of the CRM: rights recorded in the period and the latest
 * change per team (standstill). Deadlines reach the digest as calendar entries.
 */
export const ipDigestSource: DigestSource = {
  id: 'ip.rights',
  moduleId: 'ip',
  async progress(db, ctx, since) {
    if (!ctx.canAccess('ip.right.read')) return []
    const rows = await db
      .select({ teamId: ipRight.teamId, n: count() })
      .from(ipRight)
      .where(
        and(
          teamCondition(ctx.teamScope('ip.right.read'), ipRight.teamId),
          gte(ipRight.createdAt, since),
        ),
      )
      .groupBy(ipRight.teamId)
    return rows.map((row) => ({ teamId: row.teamId, kind: 'ip_rights', count: row.n }))
  },
  async lastActivity(db, ctx) {
    if (!ctx.canAccess('ip.right.read')) return []
    const rows = await db
      .select({ teamId: ipRight.teamId, at: max(ipRight.updatedAt) })
      .from(ipRight)
      .where(teamCondition(ctx.teamScope('ip.right.read'), ipRight.teamId))
      .groupBy(ipRight.teamId)
    return rows.flatMap((row) => (row.at ? [{ teamId: row.teamId, at: row.at }] : []))
  },
}
