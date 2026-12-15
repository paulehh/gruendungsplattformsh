import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Kontakte und Pipeline – the Mini-CRM of the founding teams. Contacts are
 * personal data of third parties (AI data class `personal`, no context source).
 */
export default defineModule({
  id: 'leads',
  nameKey: 'leads.module.name',
  descriptionKey: 'leads.module.description',
  status: 'active',
  toggleable: true,
  teamToggleable: true,
  defaultEnabled: true,
  permissions: {
    'leads.contact.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Kontakte, Aktivitäten und Pipeline eines Teams ansehen',
    },
    'leads.contact.manage': {
      rule: rules.ownTeamOnly,
      description: 'Kontakte, Aktivitäten und Pipeline des eigenen Teams pflegen',
    },
  },
  nav: [
    {
      to: '/kontakte',
      labelKey: 'leads.nav',
      icon: 'contacts',
      section: 'work',
      order: 26,
      // Founders only: the advisory team reads a team's contacts on its team page.
      permission: 'leads.contact.manage',
    },
  ],
  teamTabs: [
    {
      id: 'leads',
      labelKey: 'leads.teamTab',
      component: 'LeadsTeamTab',
      order: 18,
      permission: 'leads.contact.read',
    },
  ],
  retention: {
    leads_stage: {
      purpose: 'Phasen der Kontaktpflege eines Teams',
      deletedWith: 'team',
    },
    leads_contact: {
      purpose: 'Kontakte eines Teams (Name, E-Mail, Telefon)',
      deletedWith: 'team',
      note: 'Einzeln löschbar; Hinweis auf veraltete Kontakte ist offen (C5).',
    },
    leads_activity: {
      purpose: 'Aktivitäten zu einem Kontakt',
      deletedWith: 'parent',
      note: 'Mit dem Kontakt; einzeln löschbar.',
    },
  },
})
