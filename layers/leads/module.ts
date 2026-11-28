import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Kontakte und Leads – planned for session 5; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'leads',
  nameKey: 'leads.module.name',
  descriptionKey: 'leads.module.description',
  status: 'planned',
  plannedSession: 5,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'leads.contact.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Kontakte und Pipeline eines Teams ansehen',
    },
    'leads.contact.manage': {
      rule: rules.ownTeamOnly,
      description: 'Kontakte des eigenen Teams pflegen',
    },
  },
  nav: [
    {
      to: '/kontakte',
      labelKey: 'leads.nav',
      icon: 'contacts',
      section: 'planned',
      order: 30,
      permission: 'leads.contact.read',
    },
  ],
})
