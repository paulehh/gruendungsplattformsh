import { defineModule } from './shared/modules'
import { rules } from './shared/policy'

/** Shared kernel: teams and tasks are used by almost every module. */
export default defineModule({
  id: 'core',
  nameKey: 'core.module.name',
  descriptionKey: 'core.module.description',
  status: 'active',
  toggleable: false,
  defaultEnabled: true,
  permissions: {
    'core.team.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Gründungsteams ansehen (Gründer:innen: nur das eigene Team)',
    },
    'core.team.manage': {
      rule: rules.advisorsOnly,
      description: 'Gründungsteams anlegen, bearbeiten, archivieren und Phasen zuordnen',
    },
    'core.task.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Aufgaben ansehen (Gründer:innen: nur ans eigene Team adressierte)',
    },
    'core.task.create': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Aufgaben anlegen (Gründer:innen: nur für das eigene Team)',
    },
    'core.task.update': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Aufgaben bearbeiten (Gründer:innen: Status melden, eigene Aufgaben ändern)',
    },
    'core.task.delete': {
      rule: rules.advisorsOnly,
      description: 'Aufgaben löschen',
    },
  },
  teamTabs: [
    {
      id: 'tasks',
      labelKey: 'core.tasks.title',
      component: 'CoreTeamTasksTab',
      order: 40,
      permission: 'core.task.read',
    },
  ],
  dashboard: [
    {
      id: 'tasks',
      component: 'CoreTasksWidget',
      order: 20,
      audience: 'all',
      permission: 'core.task.read',
    },
  ],
  nav: [
    {
      to: '/',
      labelKey: 'core.nav.dashboard',
      icon: 'home',
      section: 'work',
      order: 0,
    },
    {
      to: '/aufgaben',
      labelKey: 'core.nav.tasks',
      icon: 'checklist',
      section: 'work',
      order: 40,
      permission: 'core.task.read',
    },
  ],
})
