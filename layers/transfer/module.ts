import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Import und Export – planned for session 7; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'transfer',
  nameKey: 'transfer.module.name',
  descriptionKey: 'transfer.module.description',
  status: 'planned',
  plannedSession: 7,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'transfer.export.run': {
      rule: rules.advisorsOnly,
      description: 'Daten der Organisation exportieren',
    },
    'transfer.import.run': { rule: rules.adminOnly, description: 'Daten importieren' },
    'transfer.subject_access.run': {
      rule: rules.adminOnly,
      description: 'Datenauskunft für eine Person erzeugen',
    },
  },
  nav: [
    {
      to: '/admin/import-export',
      labelKey: 'transfer.nav',
      icon: 'swap-vert',
      section: 'planned',
      order: 70,
      permission: 'transfer.export.run',
    },
  ],
})
