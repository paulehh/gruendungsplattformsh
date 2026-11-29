import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/**
 * Backups (K2, K3): the platform backup runs outside the app (`pnpm backup` on
 * a schedule, ADR 0022); admins see its state and the latest runs.
 */
export default defineModule({
  id: 'backup',
  nameKey: 'backup.module.name',
  descriptionKey: 'backup.module.description',
  status: 'active',
  toggleable: false,
  defaultEnabled: true,
  permissions: {
    'backup.run.read': {
      rule: rules.adminOnly,
      description: 'Stand und Verlauf der Sicherungen der Plattform ansehen',
    },
  },
  nav: [
    {
      to: '/admin/backup',
      labelKey: 'backup.nav',
      icon: 'backup',
      section: 'admin',
      order: 70,
      permission: 'backup.run.read',
    },
  ],
  retention: {
    backup_run: {
      purpose: 'Verlauf der Sicherungen (Zeitpunkt, Status, Größe; keine Inhalte)',
      deletedWith: 'age',
      days: 365,
      after: 'started_at',
      global: true,
    },
  },
})
