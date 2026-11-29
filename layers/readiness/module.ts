import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Readiness model (innovation readiness levels): self and external
 * assessment per dimension, comparison, history and measures for the next level.
 */
export default defineModule({
  id: 'readiness',
  nameKey: 'readiness.module.name',
  descriptionKey: 'readiness.module.description',
  status: 'active',
  toggleable: true,
  defaultEnabled: true,
  dependsOn: ['core', 'knowledge', 'assistant'],
  permissions: {
    'readiness.model.read': {
      rule: rules.everyone,
      description: 'Readiness-Modell (Dimensionen, Stufen, Kriterien) ansehen',
    },
    'readiness.model.manage': {
      rule: rules.adminOnly,
      description: 'Readiness-Modell der Organisation bearbeiten',
    },
    'readiness.status.read': {
      rule: rules.advisorsAndOwnTeam,
      description:
        'Bewertungsrunden, Vergleich und Verlauf ansehen (Entwürfe der Gegenseite bleiben verborgen; Fremdbewertung für das Team erst nach eigener Abgabe)',
    },
    'readiness.self.assess': {
      rule: rules.ownTeamOnly,
      description: 'Selbstbewertung des eigenen Teams bearbeiten und abgeben',
    },
    'readiness.external.assess': {
      rule: rules.advisorsOnly,
      description: 'Fremdbewertung bearbeiten und abgeben',
    },
    'readiness.round.manage': {
      rule: rules.advisorsOnly,
      description: 'Bewertungsrunden vorzeitig abschließen',
    },
    'readiness.suggestion.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Vorschläge fürs nächste Level ansehen (Gründer:innen: nur freigegebene)',
    },
    'readiness.suggestion.manage': {
      rule: rules.advisorsOnly,
      description: 'Vorschläge erzeugen, bearbeiten, freigeben, ablehnen und als Aufgaben zuweisen',
    },
  },
  nav: [
    {
      to: '/reifegrad',
      labelKey: 'readiness.nav.main',
      icon: 'radar',
      section: 'work',
      order: 20,
      permission: 'readiness.status.read',
    },
    {
      to: '/admin/reifegrad-modell',
      labelKey: 'readiness.nav.model',
      icon: 'tune',
      section: 'admin',
      order: 50,
      permission: 'readiness.model.manage',
    },
  ],
  teamTabs: [
    {
      id: 'readiness',
      labelKey: 'readiness.nav.main',
      component: 'ReadinessTeamTab',
      order: 10,
      permission: 'readiness.status.read',
    },
  ],
  dashboard: [
    {
      id: 'readiness-founder',
      component: 'ReadinessFounderWidget',
      order: 10,
      audience: 'founder',
      permission: 'readiness.status.read',
    },
    {
      id: 'readiness-advisory',
      component: 'ReadinessAdvisoryWidget',
      order: 10,
      audience: 'advisory',
      permission: 'readiness.status.read',
    },
  ],
  retention: {
    readiness_model: {
      purpose: 'Readiness-Modell der Organisation',
      deletedWith: 'organization',
    },
    readiness_dimension: {
      purpose: 'Dimensionen des Modells',
      deletedWith: 'parent',
      note: 'Mit dem Modell.',
    },
    readiness_level: {
      purpose: 'Stufen einer Dimension',
      deletedWith: 'parent',
      note: 'Mit der Dimension.',
    },
    readiness_round: {
      purpose: 'Bewertungsrunden eines Teams',
      deletedWith: 'team',
    },
    readiness_assessment: {
      purpose: 'Selbst- und Fremdbewertungen einer Runde',
      deletedWith: 'team',
    },
    readiness_rating: {
      purpose: 'Einstufungen je Dimension',
      deletedWith: 'parent',
      note: 'Mit der Bewertung.',
    },
    readiness_suggestion: {
      purpose: 'Maßnahmen fürs nächste Level',
      deletedWith: 'team',
    },
  },
})
