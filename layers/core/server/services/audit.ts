import type { Tx } from '../db/client'
import { auditLog } from '../db/schema'

export interface AuditRecord {
  organizationId: string
  /** `null` for actions without a signed-in actor (public flows, background jobs). */
  actorId: string | null
  /** `<module>.<entity>.<verb>`, e.g. `admin.member.role_changed`. */
  action: string
  entityType?: string
  entityId?: string
  /** Ids and codes only – no free text, no personal data. */
  meta?: Record<string, unknown>
}

/**
 * Writes an entry to the organization's audit trail. Usable from services
 * (explicit imports) and from flows without a request context, such as
 * accepting an invitation or a background job. Must run inside a transaction
 * bound to `organizationId` (row level security).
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
