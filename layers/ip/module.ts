import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Gewerbliche Schutzrechte – planned for session 3; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'ip',
  nameKey: 'ip.module.name',
  descriptionKey: 'ip.module.description',
  status: 'planned',
  plannedSession: 3,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'ip.right.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Schutzrechte eines Teams ansehen',
    },
    'ip.right.manage': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Schutzrechte, Fristen und Dokumente pflegen',
    },
  },
  nav: [
    {
      to: '/schutzrechte',
      labelKey: 'ip.nav',
      icon: 'gavel',
      section: 'planned',
      order: 10,
      permission: 'ip.right.read',
    },
  ],
})
