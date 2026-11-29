import { defineModule } from '../core/shared/modules'

/**
 * Platform operation (I8, ADR 0024): operators create, rename and delete
 * organizations and invite their admins under /plattform. Not a module of an
 * organization – no rights in the role matrix, no navigation; who operates
 * the platform is decided on the server (`pnpm platform:operator`).
 */
export default defineModule({
  id: 'platform',
  nameKey: 'platform.module.name',
  descriptionKey: 'platform.module.description',
  status: 'active',
  toggleable: false,
  defaultEnabled: true,
  platform: true,
  permissions: {},
  retention: {
    platform_audit_log: {
      purpose:
        'Protokoll des Plattformbetriebs: Organisationen angelegt, umbenannt, gelöscht, Admins eingeladen',
      deletedWith: 'age',
      days: 1095,
      after: 'created_at',
      global: true,
      note: 'Bleibt nach dem Löschen einer Organisation erhalten (nur Kennungen und Anzahlen).',
    },
  },
})
