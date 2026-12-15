import { and, count, desc, eq, sql } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { auditLog, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import type { AuditPageDto } from '../../shared/schemas'
import { AUDIT_PAGE_SIZE } from '../../shared/schemas'

export async function listAudit(db: Tx, ctx: RequestContext, page: number): Promise<AuditPageDto> {
  ctx.authorize('admin.audit.read')
  const inOrganization = eq(auditLog.organizationId, ctx.organization.id)

  const [totals] = await db.select({ total: count() }).from(auditLog).where(inOrganization)
  const rows = await db
    .select({
      id: auditLog.id,
      createdAt: auditLog.createdAt,
      actorName: user.name,
      action: auditLog.action,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      teamName: team.name,
      meta: auditLog.meta,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .leftJoin(
      team,
      and(eq(auditLog.entityType, 'team'), sql`${team.id}::text = ${auditLog.entityId}`),
    )
    .where(inOrganization)
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(AUDIT_PAGE_SIZE)
    .offset((page - 1) * AUDIT_PAGE_SIZE)

  return {
    items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    total: totals?.total ?? 0,
    page,
    pageSize: AUDIT_PAGE_SIZE,
  }
}
