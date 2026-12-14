import type { ExportSource } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'

/**
 * Administration has no tables of its own (members, invitations and branding
 * live in the core), but it writes audit entries: its labels name them in the
 * subject access (ADR 0021).
 */
export const adminExportSource: ExportSource = {
  id: 'admin',
  moduleId: 'admin',
  subjectColumns: [],
  auditLabels: { de: de.audit.actions, en: en.audit.actions },
}
