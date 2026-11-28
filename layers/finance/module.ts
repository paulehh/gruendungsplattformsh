import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Preismodell und Finanzplanung – planned for session 6; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'finance',
  nameKey: 'finance.module.name',
  descriptionKey: 'finance.module.description',
  status: 'planned',
  plannedSession: 6,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'finance.plan.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Preismodelle und Finanzplanung eines Teams ansehen',
    },
    'finance.plan.manage': {
      rule: rules.ownTeamOnly,
      description: 'Preismodelle und Finanzplanung des eigenen Teams bearbeiten',
    },
  },
  nav: [
    {
      to: '/finanzen',
      labelKey: 'finance.nav',
      icon: 'payments',
      section: 'planned',
      order: 40,
      permission: 'finance.plan.read',
    },
  ],
})
