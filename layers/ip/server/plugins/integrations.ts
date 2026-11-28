import { registerAiContextSource } from '#layers/assistant/server/services/context-sources'
import { registerCalendarSource } from '#layers/crm/server/services/calendar-sources'
import { registerDimensionHintSource } from '#layers/readiness/server/services/dimension-hints'
import { todayKey } from '#layers/core/shared/time'
import messages from '../../i18n/locales/de.json'
import { listDeadlinesInRange, listUpcomingDeadlines } from '../services/deadlines'
import { fill } from '../services/reminder-mail'
import { listTeamRights, teamStatusSummary } from '../services/rights'

/**
 * Where industrial property rights show up outside their own pages – each
 * time through the extension point of the other module and with the
 * caller's own rights:
 *  - CRM calendar and personal iCal feed: the deadlines,
 *  - readiness comparison: a hint next to the dimension "ip",
 *  - AI assistant: rights and deadlines as data class `ip_confidential`, only
 *    with the team's opt-in for the area "ip".
 */
export default defineNitroPlugin(() => {
  registerCalendarSource({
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
        feedSummary: fill(messages.ip.calendar.feedSummary, {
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
  })

  registerDimensionHintSource({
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
  })

  const kinds = messages.ip.kinds
  const statuses = messages.ip.statuses
  registerAiContextSource({
    id: 'ip.rights',
    moduleId: 'ip',
    area: 'ip',
    dataClass: 'ip_confidential',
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
  })
})
