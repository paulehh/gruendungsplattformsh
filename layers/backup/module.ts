import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Backup und Wiederherstellung – planned for session 7; ships data model draft, navigation and empty state. */
export default defineModule({
  id: 'backup',
  nameKey: 'backup.module.name',
  descriptionKey: 'backup.module.description',
  status: 'planned',
  plannedSession: 7,
  toggleable: true,
  defaultEnabled: true,
  permissions: {
    'backup.run.read': {
      rule: rules.adminOnly,
      description: 'Sicherungen und deren Status ansehen',
    },
    'backup.run.manage': {
      rule: rules.adminOnly,
      description: 'Sicherung anstoßen und Organisations-Export erzeugen',
    },
  },
  nav: [
    {
      to: '/admin/backup',
      labelKey: 'backup.nav',
      icon: 'cloud-sync',
      section: 'planned',
      order: 60,
      permission: 'backup.run.read',
    },
  ],
})
