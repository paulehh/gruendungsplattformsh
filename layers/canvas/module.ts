import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Business Model Canvas – planned for session 2; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'canvas',
  nameKey: 'canvas.module.name',
  descriptionKey: 'canvas.module.description',
  status: 'planned',
  plannedSession: 2,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'canvas.board.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Canvas eines Teams ansehen',
    },
    'canvas.board.edit': {
      rule: rules.ownTeamOnly,
      description: 'Canvas des eigenen Teams bearbeiten und Versionen anlegen',
    },
    'canvas.comment.manage': { rule: rules.advisorsOnly, description: 'Canvas kommentieren' },
  },
  nav: [
    {
      to: '/canvas',
      labelKey: 'canvas.nav',
      icon: 'view-quilt',
      section: 'planned',
      order: 20,
      permission: 'canvas.board.read',
    },
  ],
})
