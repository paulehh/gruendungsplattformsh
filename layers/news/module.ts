import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * News und Förderprogramme (H9): sources the advisory team maintains (RSS,
 * Atom, web pages), fetched by the server as a background job (ADR 0019),
 * summarized by the assistant, curated and forwarded to founding teams.
 * Data class `knowledge` (public information).
 */
export default defineModule({
  id: 'news',
  nameKey: 'news.module.name',
  descriptionKey: 'news.module.description',
  status: 'active',
  toggleable: true,
  teamToggleable: true,
  defaultEnabled: true,
  dependsOn: ['crm', 'assistant'],
  permissions: {
    'news.item.read': {
      rule: rules.advisorsOnly,
      description: 'Neue und kuratierte Meldungen sowie Quellen ansehen',
    },
    'news.item.manage': {
      rule: rules.advisorsOnly,
      description:
        'Meldungen übernehmen, verwerfen, bearbeiten, zusammenfassen lassen, von Hand erfassen und an Teams weiterleiten',
    },
    'news.source.manage': {
      rule: rules.advisorsOnly,
      description: 'Quellen anlegen, ändern, löschen und den Abruf starten',
    },
    'news.share.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Förderhinweise ansehen, die das Beratungsteam an ein Team weitergeleitet hat',
    },
  },
  nav: [
    {
      to: '/news',
      labelKey: 'news.nav',
      icon: 'newspaper',
      section: 'knowledge',
      order: 30,
      // Founders see what was forwarded to their team on the same page.
      permission: 'news.share.read',
    },
  ],
  teamTabs: [
    {
      id: 'news',
      labelKey: 'news.teamTab.label',
      component: 'NewsTeamTab',
      order: 19,
      permission: 'news.share.read',
    },
  ],
  dashboard: [
    {
      id: 'news-shared',
      component: 'NewsSharedWidget',
      order: 28,
      audience: 'founder',
      permission: 'news.share.read',
    },
  ],
  retention: {
    news_source: {
      purpose: 'Nachrichtenquellen (Feeds)',
      deletedWith: 'organization',
      note: 'Einzeln löschbar.',
    },
    news_item: {
      purpose: 'Abgerufene und kuratierte Meldungen',
      deletedWith: 'organization',
      note: 'Einzeln löschbar; eine automatische Löschung alter Meldungen ist offen.',
    },
    news_share: {
      purpose: 'Meldungen, die mit einem Team geteilt wurden',
      deletedWith: 'team',
      note: 'Mit der Meldung; einzeln löschbar.',
    },
  },
})
