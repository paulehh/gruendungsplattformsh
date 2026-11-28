import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** Organization administration: who has access, how the platform looks, what is switched on. */
export default defineModule({
  id: 'admin',
  nameKey: 'admin.module.name',
  descriptionKey: 'admin.module.description',
  status: 'active',
  toggleable: false,
  defaultEnabled: true,
  permissions: {
    'admin.member.read': {
      rule: rules.adminOnly,
      description: 'Mitglieder der Organisation mit Rolle und Status ansehen',
    },
    'admin.member.manage': {
      rule: rules.adminOnly,
      description: 'Rollen ändern, Mitglieder deaktivieren und reaktivieren',
    },
    'admin.invitation.manage': {
      rule: rules.adminOnly,
      description: 'Personen einladen, Einladungen ansehen und widerrufen',
    },
    'admin.branding.manage': {
      rule: rules.adminOnly,
      description: 'Logo, Primärfarbe, Impressum und Datenschutzerklärung pflegen',
    },
    'admin.module.manage': {
      rule: rules.adminOnly,
      description: 'Module für die Organisation ein- und ausschalten',
    },
    'admin.phase.manage': {
      rule: rules.adminOnly,
      description: 'Betreuungsphasen anlegen, umbenennen, sortieren und entfernen',
    },
    'admin.audit.read': {
      rule: rules.adminOnly,
      description: 'Protokoll sicherheitsrelevanter Aktionen einsehen',
    },
  },
  nav: [
    {
      to: '/admin/nutzer',
      labelKey: 'admin.nav.members',
      icon: 'group',
      section: 'admin',
      order: 10,
      permission: 'admin.member.read',
    },
    {
      to: '/admin/erscheinungsbild',
      labelKey: 'admin.nav.branding',
      icon: 'palette',
      section: 'admin',
      order: 20,
      permission: 'admin.branding.manage',
    },
    {
      to: '/admin/betreuungsphasen',
      labelKey: 'admin.nav.phases',
      icon: 'view-kanban',
      section: 'admin',
      order: 25,
      permission: 'admin.phase.manage',
    },
    {
      to: '/admin/module',
      labelKey: 'admin.nav.modules',
      icon: 'extension',
      section: 'admin',
      order: 30,
      permission: 'admin.module.manage',
    },
    {
      to: '/admin/protokoll',
      labelKey: 'admin.nav.audit',
      icon: 'history',
      section: 'admin',
      order: 40,
      permission: 'admin.audit.read',
    },
  ],
})
