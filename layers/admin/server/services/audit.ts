import { count, desc, eq } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { auditLog, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import type { AuditPageDto } from '../../shared/schemas'
import { AUDIT_PAGE_SIZE } from '../../shared/schemas'

export interface AuditRecord {
  organizationId: string
  /** `null` for actions without a signed-in actor. */
  actorId: string | null
  /** `<module>.<entity>.<verb>`, e.g. `admin.member.role_changed`. */
  action: string
  entityType?: string
  entityId?: string
  /** Ids and codes only – no free text, no personal data. */
  meta?: Record<string, unknown>
}

/**
 * Writes an audit entry. Same table as core's `writeAudit`, but usable from
 * services (explicit imports) and for flows without a request context, such
 * as accepting an invitation.
 */
export async function recordAudit(db: Tx, record: AuditRecord): Promise<void> {
  await db.insert(auditLog).values({
    organizationId: record.organizationId,
    actorId: record.actorId,
    action: record.action,
    entityType: record.entityType,
    entityId: record.entityId,
    meta: record.meta ?? {},
  })
}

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
      meta: auditLog.meta,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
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
