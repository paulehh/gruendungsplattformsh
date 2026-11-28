import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Knowledge base: shared content for founders and the advisory team. */
export default defineModule({
  id: 'knowledge',
  nameKey: 'knowledge.module.name',
  descriptionKey: 'knowledge.module.description',
  status: 'active',
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'knowledge.article.read': {
      rule: rules.everyone,
      description:
        'Wissensdatenbank lesen (Gründer:innen: nur veröffentlichte Artikel für alle Zielgruppen)',
    },
    'knowledge.article.manage': {
      rule: rules.advisorsOnly,
      description: 'Artikel anlegen, bearbeiten, veröffentlichen und löschen',
    },
    'knowledge.category.manage': {
      rule: rules.advisorsOnly,
      description: 'Kategorien der Wissensdatenbank verwalten',
    },
    'knowledge.import.run': {
      rule: rules.advisorsOnly,
      description: 'Artikel aus JSON/CSV importieren',
    },
  },
  nav: [
    {
      to: '/wissen',
      labelKey: 'knowledge.nav.articles',
      icon: 'menu-book',
      section: 'knowledge',
      order: 10,
      permission: 'knowledge.article.read',
    },
  ],
})
