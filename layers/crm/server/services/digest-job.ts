import { and, eq, inArray, sql } from 'drizzle-orm'
import type { Database } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, user } from '../../../core/server/db/schema'
import { buildContextForUser } from '../../../core/server/services/context'
import type { ModuleDefinition } from '../../../core/shared/modules'
import { isDigestEmpty } from '../../shared/digest'
import { crmDigestDelivery, crmDigestOptOut } from '../db/schema'
import { buildDigest } from './digest'
import { buildDigestMail } from './digest-mail'

export const WEEKLY_DIGEST_JOB = 'crm.weekly-digest'

export interface DigestRunOptions {
  db: Database
  modules: readonly ModuleDefinition[]
  /** `YYYY-MM-DD` in the platform time zone: the day of the run (a Monday). */
  today: string
  appUrl: string
  send(mail: { to: string; subject: string; text: string }): Promise<void>
  log?(event: string, data: Record<string, unknown>): void
}

export interface DigestRunResult {
  organizations: number
  mails: number
  skippedEmpty: number
  failedMails: number
}

/**
 * Sends the weekly digest to everyone of the advisory team (admins and
 * advisors with an active membership) who has not opted out. Each digest is
 * built with the recipient's own context, so it holds exactly what they may
 * see. A delivery is claimed before sending (unique per person and week) and
 * released when the mail fails, so a retry sends it – and never twice.
 */
export async function runWeeklyDigest(options: DigestRunOptions): Promise<DigestRunResult> {
  const log = options.log ?? (() => {})
  const result: DigestRunResult = { organizations: 0, mails: 0, skippedEmpty: 0, failedMails: 0 }
  const organizations = await options.db.execute<{ id: string }>(
    sql`select id from app_organization_ids() as id`,
  )

  for (const { id: organizationId } of organizations.rows) {
    const scope = { organizationId, userId: null }
    const { recipients, organizationName } = await withTenant(options.db, scope, async (tx) => {
      const [org] = await tx
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, organizationId))
      const optedOut = tx.select({ userId: crmDigestOptOut.userId }).from(crmDigestOptOut)
      const rows = await tx
        .select({ userId: user.id, name: user.name, email: user.email })
        .from(membership)
        .innerJoin(user, eq(user.id, membership.userId))
        .where(
          and(
            eq(membership.organizationId, organizationId),
            eq(membership.status, 'active'),
            inArray(membership.role, ['admin', 'advisor']),
            sql`${membership.userId} not in ${optedOut}`,
          ),
        )
      return { recipients: rows, organizationName: org?.name ?? '' }
    })
    if (recipients.length === 0) continue
    result.organizations += 1

    for (const recipient of recipients) {
      const ctx = await buildContextForUser(
        options.db,
        options.modules,
        recipient.userId,
        organizationId,
      )
      if (!ctx || !ctx.isModuleEnabled('crm') || !ctx.canAccess('crm.digest.read')) continue
      const digest = await withTenant(options.db, ctx.scope, (tx) =>
        buildDigest(tx, ctx, options.today),
      )
      if (isDigestEmpty(digest)) {
        result.skippedEmpty += 1
        continue
      }
      const claimed = await withTenant(options.db, scope, (tx) =>
        tx
          .insert(crmDigestDelivery)
          .values({ organizationId, userId: recipient.userId, week: options.today })
          .onConflictDoNothing()
          .returning({ id: crmDigestDelivery.id }),
      )
      // Sent already (an earlier attempt or another instance).
      if (claimed.length === 0) continue
      try {
        await options.send(
          buildDigestMail({
            to: recipient.email,
            recipientName: recipient.name,
            organizationName,
            digest,
            link: `${options.appUrl}/wochenueberblick`,
            locale: ctx.locale,
          }),
        )
        result.mails += 1
      } catch {
        result.failedMails += 1
        log('crm.digest.mail_failed', { organizationId, userId: recipient.userId })
        await withTenant(options.db, scope, (tx) =>
          tx.delete(crmDigestDelivery).where(eq(crmDigestDelivery.id, claimed[0]!.id)),
        )
      }
    }
  }
  return result
}
