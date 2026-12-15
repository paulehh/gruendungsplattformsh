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
    'knowledge.faq.read': {
      rule: rules.advisorsOnly,
      description:
        'Spickzettel des Beratungsteams lesen (Fragen und Antworten; pflegen mit knowledge.article.manage)',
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
    {
      to: '/wissen/spickzettel',
      labelKey: 'knowledge.nav.faq',
      icon: 'lightbulb',
      section: 'knowledge',
      order: 15,
      permission: 'knowledge.faq.read',
    },
  ],
  retention: {
    knowledge_category: {
      purpose: 'Kategorien der Wissensdatenbank',
      deletedWith: 'organization',
      note: 'Einzeln löschbar.',
    },
    knowledge_article: {
      purpose: 'Artikel der Wissensdatenbank',
      deletedWith: 'organization',
      note: 'Einzeln löschbar.',
    },
    knowledge_article_link: {
      purpose: 'Verweise eines Artikels',
      deletedWith: 'parent',
      note: 'Mit dem Artikel.',
    },
    knowledge_chunk: {
      purpose: 'Suchindex (Textabschnitte und Embeddings) eines Artikels',
      deletedWith: 'parent',
      note: 'Mit dem Artikel; wird bei jeder Änderung neu erzeugt.',
    },
  },
})
