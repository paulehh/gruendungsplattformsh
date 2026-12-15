import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Business Model Canvas: the team works on its business model (also several
 * people at once), saves versions, and the advisory team comments on fields.
 */
export default defineModule({
  id: 'canvas',
  nameKey: 'canvas.module.name',
  descriptionKey: 'canvas.module.description',
  status: 'active',
  toggleable: true,
  teamToggleable: true,
  defaultEnabled: true,
  permissions: {
    'canvas.board.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Canvas eines Teams und seine Versionen ansehen',
    },
    'canvas.board.edit': {
      rule: rules.ownTeamOnly,
      description:
        'Canvas des eigenen Teams anlegen und bearbeiten, Versionen speichern und wiederherstellen',
    },
    'canvas.comment.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Kommentare des Beratungsteams zum Canvas lesen',
    },
    'canvas.comment.manage': {
      rule: rules.advisorsOnly,
      description: 'Felder des Canvas kommentieren und Kommentare löschen',
    },
    'canvas.comment.resolve': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Kommentare als erledigt markieren oder wieder öffnen',
    },
  },
  nav: [
    {
      to: '/canvas',
      labelKey: 'canvas.nav',
      icon: 'view-quilt',
      section: 'work',
      order: 25,
      permission: 'canvas.board.read',
    },
  ],
  teamTabs: [
    {
      id: 'canvas',
      labelKey: 'canvas.tab.label',
      component: 'CanvasTeamTab',
      order: 15,
      permission: 'canvas.board.read',
    },
  ],
  retention: {
    canvas_board: {
      purpose: 'Business Model Canvas eines Teams',
      deletedWith: 'team',
    },
    canvas_version: {
      purpose: 'Gespeicherte Versionen eines Canvas',
      deletedWith: 'parent',
      note: 'Mit dem Canvas.',
    },
    canvas_comment: {
      purpose: 'Kommentare zu einem Canvas',
      deletedWith: 'parent',
      note: 'Mit dem Canvas; einzeln löschbar.',
    },
  },
})
