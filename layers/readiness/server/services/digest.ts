import { and, count, eq, gte, max } from 'drizzle-orm'
import { teamCondition } from '../../../core/server/services/teams'
import type { DigestSource } from '../../../crm/server/services/digest'
import { readinessAssessment, readinessRound } from '../db/schema'

/**
 * Readiness in the weekly digest of the CRM: submitted assessments and
 * completed rounds of the period, latest assessment activity per team.
 * Registered by `server/plugins/digest.ts`; labels under `crm.digest.kinds`.
 */
export const readinessDigestSource: DigestSource = {
  id: 'readiness.rounds',
  moduleId: 'readiness',
  async progress(db, ctx, since) {
    if (!ctx.canAccess('readiness.status.read')) return []
    const scope = ctx.teamScope('readiness.status.read')
    const submitted = await db
      .select({ teamId: readinessAssessment.teamId, n: count() })
      .from(readinessAssessment)
      .where(
        and(
          teamCondition(scope, readinessAssessment.teamId),
          eq(readinessAssessment.status, 'submitted'),
          gte(readinessAssessment.submittedAt, since),
        ),
      )
      .groupBy(readinessAssessment.teamId)
    const completed = await db
      .select({ teamId: readinessRound.teamId, n: count() })
      .from(readinessRound)
      .where(
        and(
          teamCondition(scope, readinessRound.teamId),
          eq(readinessRound.status, 'closed'),
          gte(readinessRound.closedAt, since),
        ),
      )
      .groupBy(readinessRound.teamId)
    return [
      ...submitted.map((row) => ({
        teamId: row.teamId,
        kind: 'readiness_assessments',
        count: row.n,
      })),
      ...completed.map((row) => ({ teamId: row.teamId, kind: 'readiness_rounds', count: row.n })),
    ]
  },
  async lastActivity(db, ctx) {
    if (!ctx.canAccess('readiness.status.read')) return []
    const rows = await db
      .select({ teamId: readinessAssessment.teamId, at: max(readinessAssessment.updatedAt) })
      .from(readinessAssessment)
      .where(teamCondition(ctx.teamScope('readiness.status.read'), readinessAssessment.teamId))
      .groupBy(readinessAssessment.teamId)
    return rows.flatMap((row) => (row.at ? [{ teamId: row.teamId, at: row.at }] : []))
  },
}
