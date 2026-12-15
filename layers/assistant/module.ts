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
  teamToggleable: true,
  defaultEnabled: true,
  dependsOn: ['core', 'knowledge', 'crm'],
  permissions: {
    'assistant.chat.use': {
      rule: rules.everyone,
      description:
        'KI-Assistenten nutzen (eigene Unterhaltungen, dazu lesend die mit einem geteilten; Kontext nur im Rahmen der eigenen Rechte)',
    },
    'assistant.conversation.share': {
      rule: rules.everyone,
      description:
        'Eigene Unterhaltungen lesend teilen – mit dem eigenen bzw. betreuten Team oder dem Beratungsteam, nur wenn alle verwendeten Daten für sie sichtbar sind',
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
  retention: {
    ai_settings: {
      purpose: 'KI-Einstellungen der Organisation',
      deletedWith: 'organization',
    },
    ai_data_policy: {
      purpose: 'Datenklassen-Matrix für KI-Anfragen',
      deletedWith: 'organization',
    },
    ai_team_consent: {
      purpose: 'Freigaben eines Teams für den KI-Assistenten',
      deletedWith: 'team',
    },
    ai_conversation: {
      purpose: 'Gespräche mit dem KI-Assistenten',
      deletedWith: 'age',
      days: 365,
      after: 'updated_at',
      note: 'Auch mit dem Konto; die Nachrichten verschwinden mit dem Gespräch.',
    },
    ai_message: {
      purpose: 'Nachrichten eines Gesprächs mit dem KI-Assistenten',
      deletedWith: 'parent',
      note: 'Mit dem Gespräch.',
    },
    ai_conversation_share: {
      purpose: 'Freigabe eines Gesprächs mit dem KI-Assistenten an Team oder Beratungsteam',
      deletedWith: 'parent',
      note: 'Beim Widerruf, mit dem Gespräch und – bei einer Freigabe an ein Team – mit dem Team.',
    },
    ai_audit_log: {
      purpose:
        'Nachweis jeder Anfrage an ein KI-Modell (Zweck, Datenklassen, Anbieter; keine Inhalte)',
      deletedWith: 'age',
      days: 730,
      after: 'created_at',
    },
  },
})
