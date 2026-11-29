import { desc, eq, sql } from 'drizzle-orm'
import type { Queryable, Tx } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import type { PlatformAuditEntryDto } from '../../shared/schemas'
import { platformAuditLog } from '../db/schema'

/**
 * Protocol of the platform operation (I8, ADR 0024). Every action of an
 * operator lands here – and, as long as the organization exists, also in
 * its own audit log, where its admins see it. Explicit imports only.
 */
export interface PlatformAuditRecord {
  /** `null` for the command line on the server. */
  actorId: string | null
  /** `platform.<entity>.<verb>` */
  action: string
  targetOrganizationId: string | null
  /** Ids and counts only – no names, no e-mail addresses. */
  meta?: Record<string, unknown>
}

export async function recordPlatformAudit(db: Queryable, record: PlatformAuditRecord) {
  await db.insert(platformAuditLog).values({
    actorId: record.actorId,
    action: record.action,
    targetOrganizationId: record.targetOrganizationId,
    meta: record.meta ?? {},
  })
}

/**
 * The latest entries with the current names of the organizations. Runs in the
 * transaction of an operator (`app_platform_organizations` checks that).
 */
export async function listPlatformAudit(db: Tx, limit = 50): Promise<PlatformAuditEntryDto[]> {
  const rows = await db
    .select({ entry: platformAuditLog, actorName: user.name })
    .from(platformAuditLog)
    .leftJoin(user, eq(user.id, platformAuditLog.actorId))
    .orderBy(desc(platformAuditLog.createdAt), desc(platformAuditLog.id))
    .limit(limit)
  const organizations = await db.execute<{ id: string; name: string }>(
    sql`select id, name from app_platform_organizations()`,
  )
  const names = new Map(organizations.rows.map((row) => [row.id, row.name]))
  return rows.map(({ entry, actorName }) => ({
    id: entry.id,
    action: entry.action,
    actorName,
    organizationName: entry.targetOrganizationId
      ? (names.get(entry.targetOrganizationId) ?? null)
      : null,
    targetOrganizationId: entry.targetOrganizationId,
    createdAt: entry.createdAt.toISOString(),
  }))
}
