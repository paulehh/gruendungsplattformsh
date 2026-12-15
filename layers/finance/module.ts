import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Preismodell und Finanzplanung: price calculations, a plan of revenue,
 * costs and liquidity over three to five years, three scenarios and the
 * export as XLSX or CSV. Only the team edits; the advisory team reads along.
 */
export default defineModule({
  id: 'finance',
  nameKey: 'finance.module.name',
  descriptionKey: 'finance.module.description',
  status: 'active',
  toggleable: true,
  teamToggleable: true,
  defaultEnabled: true,
  permissions: {
    'finance.plan.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Preismodelle und Finanzplanung eines Teams ansehen und exportieren',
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
      section: 'work',
      order: 27,
      // Founders only: the advisory team reads a team's plan on its team page.
      permission: 'finance.plan.manage',
    },
  ],
  teamTabs: [
    {
      id: 'finance',
      labelKey: 'finance.teamTab',
      component: 'FinanceTeamTab',
      order: 19,
      permission: 'finance.plan.read',
    },
  ],
  retention: {
    finance_price_model: {
      purpose: 'Preiskalkulationen eines Teams',
      deletedWith: 'team',
      note: 'Einzeln löschbar.',
    },
    finance_plan: {
      purpose: 'Finanzplanung eines Teams',
      deletedWith: 'team',
    },
    finance_line: {
      purpose: 'Positionen der Finanzplanung',
      deletedWith: 'team',
      note: 'Einzeln löschbar.',
    },
  },
})
