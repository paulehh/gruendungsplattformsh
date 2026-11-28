import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Gewerbliche Schutzrechte: patents, utility models, trademarks and designs
 * of a team with deadlines (calendar, reminder e-mails), documents and
 * freedom-to-operate notes. Data class `ip_confidential`.
 */
export default defineModule({
  id: 'ip',
  nameKey: 'ip.module.name',
  descriptionKey: 'ip.module.description',
  status: 'active',
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'ip.right.read': {
      rule: rules.advisorsAndOwnTeam,
      description:
        'Schutzrechte eines Teams mit Fristen, Dokumenten und FTO-Notizen ansehen und Dokumente herunterladen',
    },
    'ip.right.manage': {
      rule: rules.advisorsAndOwnTeam,
      description:
        'Schutzrechte erfassen, ändern und löschen; Fristen, Dokumente und FTO-Notizen pflegen',
    },
  },
  nav: [
    {
      to: '/schutzrechte',
      labelKey: 'ip.nav',
      icon: 'gavel',
      section: 'work',
      order: 27,
      permission: 'ip.right.read',
    },
  ],
  teamTabs: [
    {
      id: 'ip',
      labelKey: 'ip.nav',
      component: 'IpTeamTab',
      order: 17,
      permission: 'ip.right.read',
    },
  ],
  dashboard: [
    {
      id: 'ip-deadlines',
      component: 'IpDeadlinesWidget',
      order: 27,
      audience: 'all',
      permission: 'ip.right.read',
    },
  ],
})
