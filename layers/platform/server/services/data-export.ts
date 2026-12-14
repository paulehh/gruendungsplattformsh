import { and, asc, eq } from 'drizzle-orm'
import type { ExportSource } from '../../../transfer/server/services/sources'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess, labelOf } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { platformAuditLog } from '../db/schema'

/**
 * Platform operation in the subject access (ADR 0021, 0024). An
 * organization's admins see what a person did as platform operator IN THIS
 * organization – never actions concerning other organizations. Whether the
 * person operates the platform at all (`platform_operator`) is no data of
 * the organization; the operators answer that from the database. Texts in
 * the language of the caller (M7).
 */
const messages = localized({ de, en })

export const platformExportSource: ExportSource = {
  id: 'platform',
  moduleId: 'platform',
  auditLabels: { de: de.audit.actions, en: en.audit.actions },
  subjectColumns: ['platform_operator.user_id', 'platform_audit_log.actor_id'],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    const rows = await db
      .select()
      .from(platformAuditLog)
      .where(
        and(
          eq(platformAuditLog.actorId, subject.userId),
          eq(platformAuditLog.targetOrganizationId, ctx.organization.id),
        ),
      )
      .orderBy(asc(platformAuditLog.createdAt), asc(platformAuditLog.id))
    const texts = messages(ctx.locale)
    const text = texts.platform.export
    return {
      tables: [
        {
          id: 'platform.actions',
          title: text.title,
          columns: [
            { key: 'action', label: text.action },
            { key: 'createdAt', label: text.createdAt, type: 'datetime' },
          ],
          rows: rows.map((row) => ({
            action: labelOf(texts.audit.actions, row.action),
            createdAt: row.createdAt.toISOString(),
          })),
        },
      ],
    }
  },
}
