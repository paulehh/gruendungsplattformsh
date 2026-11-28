import type { Tx } from '../db/client'
import { auditLog } from '../db/schema'

export interface AuditEntry {
  /** `<module>.<entity>.<verb>`, e.g. `admin.member.role_changed`. */
  action: string
  entityType?: string
  entityId?: string
  /** Ids and codes only – no free text, no personal data. */
  meta?: Record<string, unknown>
}

/** Records a security relevant action in the organization's audit trail. */
export async function writeAudit(db: Tx, ctx: AppContext, entry: AuditEntry): Promise<void> {
  await db.insert(auditLog).values({
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    meta: entry.meta ?? {},
  })
}
