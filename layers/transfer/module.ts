import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Data export and subject access (ADR 0021). Always on: the subject access
 * is a legal duty of every organization (Art. 15 GDPR).
 */
export default defineModule({
  id: 'transfer',
  nameKey: 'transfer.module.name',
  descriptionKey: 'transfer.module.description',
  status: 'active',
  toggleable: false,
  defaultEnabled: true,
  permissions: {
    'transfer.team_export.run': {
      rule: rules.advisorsAndOwnTeam,
      description:
        'Datenpaket eines Gründungsteams herunterladen (Gründer:innen: nur das eigene Team; enthält nur, was die Person sehen darf)',
    },
    'transfer.subject_access.run': {
      rule: rules.adminOnly,
      description:
        'Datenauskunft nach Art. 15 DSGVO für eine Person der Organisation erzeugen (alle Module, wird protokolliert)',
    },
    'transfer.import.run': { rule: rules.adminOnly, description: 'Daten importieren' },
  },
  nav: [
    {
      to: '/datenexport',
      labelKey: 'transfer.nav.export',
      icon: 'folder-zip',
      section: 'work',
      order: 90,
      permission: 'transfer.team_export.run',
    },
    {
      to: '/admin/datenauskunft',
      labelKey: 'transfer.nav.subjectAccess',
      icon: 'person-search',
      section: 'admin',
      order: 55,
      permission: 'transfer.subject_access.run',
    },
  ],
})
