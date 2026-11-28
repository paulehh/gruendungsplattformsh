import type { Tx } from '../db/client'
import type { AuditRecord } from '../services/audit'
import { recordAudit } from '../services/audit'

export type AuditEntry = Omit<AuditRecord, 'organizationId' | 'actorId'>

/** Records a security relevant action of the signed-in user in the audit trail. */
export async function writeAudit(db: Tx, ctx: AppContext, entry: AuditEntry): Promise<void> {
  await recordAudit(db, {
    ...entry,
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
  })
}
