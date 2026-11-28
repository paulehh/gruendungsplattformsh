import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** News und Förderprogramme – planned for session 4; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'news',
  nameKey: 'news.module.name',
  descriptionKey: 'news.module.description',
  status: 'planned',
  plannedSession: 4,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'news.item.read': { rule: rules.advisorsOnly, description: 'News und Förderhinweise ansehen' },
    'news.item.manage': {
      rule: rules.advisorsOnly,
      description: 'News kuratieren und an Teams weiterleiten',
    },
    'news.source.manage': { rule: rules.advisorsOnly, description: 'Quellen verwalten' },
  },
  nav: [
    {
      to: '/news',
      labelKey: 'news.nav',
      icon: 'newspaper',
      section: 'planned',
      order: 50,
      permission: 'news.item.read',
    },
  ],
})
