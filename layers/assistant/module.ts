import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * AI assistant with fine-grained data control: provider abstraction, data
 * class matrix per organization, opt-in per team, audit log, escalation to
 * the advisory team.
 */
export default defineModule({
  id: 'assistant',
  nameKey: 'assistant.module.name',
  descriptionKey: 'assistant.module.description',
  status: 'active',
  toggleable: true,
  defaultEnabled: true,
  dependsOn: ['core', 'knowledge', 'crm'],
  permissions: {
    'assistant.chat.use': {
      rule: rules.everyone,
      description:
        'KI-Assistenten nutzen (eigene Unterhaltungen; Kontext nur im Rahmen der eigenen Rechte)',
    },
    'assistant.consent.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Datenfreigabe eines Teams für den Assistenten einsehen',
    },
    'assistant.consent.manage': {
      rule: rules.ownTeamOnly,
      description: 'Datenfreigabe des eigenen Teams für den Assistenten festlegen (Opt-in)',
    },
    'assistant.settings.manage': {
      rule: rules.adminOnly,
      description: 'KI-Provider und Datenklassen-Matrix der Organisation festlegen',
    },
    'assistant.audit.read': {
      rule: rules.adminOnly,
      description: 'KI-Audit-Log einsehen',
    },
    'assistant.briefing.use': {
      rule: rules.advisorsOnly,
      description:
        'KI-Briefing zu einem Team erstellen (Stand und Gesprächsvorbereitung; nur vom Team freigegebene Daten)',
    },
  },
  nav: [
    {
      to: '/assistent',
      labelKey: 'assistant.nav.chat',
      icon: 'auto-awesome',
      section: 'knowledge',
      order: 20,
      permission: 'assistant.chat.use',
    },
    {
      to: '/admin/ki',
      labelKey: 'assistant.nav.settings',
      icon: 'shield',
      section: 'admin',
      order: 60,
      permission: 'assistant.settings.manage',
    },
  ],
  teamTabs: [
    {
      id: 'briefing',
      labelKey: 'assistant.briefing.tab',
      component: 'AssistantBriefingTab',
      order: 40,
      permission: 'assistant.briefing.use',
    },
  ],
})
