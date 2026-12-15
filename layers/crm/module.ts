import { defineModule } from '../core/shared/modules'
import { rules } from '../core/shared/policy'

/** CRM of the advisory team. Team create/update/move use `core.team.manage`. */
export default defineModule({
  id: 'crm',
  nameKey: 'crm.module.name',
  descriptionKey: 'crm.module.description',
  status: 'active',
  toggleable: false,
  defaultEnabled: true,
  permissions: {
    'crm.board.read': {
      rule: rules.advisorsOnly,
      description: 'Teamübersicht als Tabelle und Kanban sowie Teamdetailseite öffnen',
    },
    'crm.note.read': {
      rule: rules.advisorsOnly,
      description: 'Interne Beratungsnotizen lesen (für Gründer:innen nie sichtbar)',
    },
    'crm.note.manage': {
      rule: rules.advisorsOnly,
      description: 'Interne Beratungsnotizen anlegen und löschen, Links zu Dateien anhängen',
    },
    'crm.appointment.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Termine ansehen (Gründer:innen: nur fürs eigene Team freigegebene)',
    },
    'crm.appointment.manage': {
      rule: rules.advisorsOnly,
      description: 'Termine und Fristen anlegen, ändern und löschen',
    },
    'crm.calendar.subscribe': {
      rule: { admin: 'org', advisor: 'org', founder: 'self' },
      description:
        'Eigenen Kalender-Link (iCal) erstellen, erneuern und beenden; enthält nur, was die Person selbst sehen darf',
    },
    'crm.consultation.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Gesprächsanfragen ansehen (Gründer:innen: nur die des eigenen Teams)',
    },
    'crm.consultation.create': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Gesprächsanfrage stellen (Gründer:innen: nur fürs eigene Team)',
    },
    'crm.digest.read': {
      rule: rules.advisorsOnly,
      description:
        'Wochenüberblick (Fortschritt, Stillstand, offene Anfragen) ansehen und per E-Mail erhalten',
    },
    'crm.consultation.manage': {
      rule: rules.advisorsOnly,
      description: 'Gesprächsanfragen bearbeiten (terminieren, erledigen, verwerfen)',
    },
  },
  nav: [
    {
      to: '/teams',
      labelKey: 'crm.nav.teams',
      icon: 'groups',
      section: 'work',
      order: 10,
      permission: 'crm.board.read',
    },
    {
      to: '/wochenueberblick',
      labelKey: 'crm.nav.digest',
      icon: 'trending-up',
      section: 'work',
      order: 12,
      permission: 'crm.digest.read',
    },
    {
      to: '/kalender',
      labelKey: 'crm.nav.calendar',
      icon: 'calendar-month',
      section: 'work',
      order: 30,
      permission: 'crm.appointment.read',
    },
    {
      to: '/anfragen',
      labelKey: 'crm.nav.consultations',
      icon: 'forum',
      section: 'work',
      order: 35,
      permission: 'crm.consultation.manage',
    },
  ],
  teamTabs: [
    {
      id: 'overview',
      labelKey: 'crm.team.tabs.overview',
      component: 'CrmTeamOverviewTab',
      order: 0,
      permission: 'crm.board.read',
    },
    {
      id: 'notes',
      labelKey: 'crm.team.tabs.notes',
      component: 'CrmTeamNotesTab',
      order: 20,
      permission: 'crm.note.read',
    },
    {
      id: 'appointments',
      labelKey: 'crm.team.tabs.appointments',
      component: 'CrmTeamAppointmentsTab',
      order: 30,
      permission: 'crm.appointment.read',
    },
  ],
  dashboard: [
    {
      id: 'consultations',
      component: 'CrmConsultationsWidget',
      order: 10,
      audience: 'advisory',
      permission: 'crm.consultation.manage',
    },
    {
      id: 'appointments',
      component: 'CrmAppointmentsWidget',
      order: 25,
      audience: 'all',
      permission: 'crm.appointment.read',
    },
    {
      id: 'request-consultation',
      component: 'CrmRequestConsultationWidget',
      order: 35,
      audience: 'founder',
      permission: 'crm.consultation.create',
    },
  ],
  retention: {
    crm_note: {
      purpose: 'Interne Notizen des Beratungsteams zu einem Team',
      deletedWith: 'team',
      note: 'Einzeln löschbar.',
    },
    crm_note_link: {
      purpose: 'Links zu Dateien an internen Notizen, z. B. zum Gesprächsprotokoll',
      deletedWith: 'parent',
      note: 'Gelöscht mit der Notiz; einzeln entfernbar.',
    },
    crm_appointment: {
      purpose: 'Termine und Fristen',
      deletedWith: 'team',
      note: 'Einzeln löschbar; Termine ohne Team bleiben, bis das Beratungsteam sie löscht.',
    },
    crm_consultation_request: {
      purpose: 'Gesprächsanfragen eines Teams',
      deletedWith: 'team',
    },
    crm_calendar_feed: {
      purpose: 'Persönlicher Kalender-Link (nur Hash des Tokens)',
      deletedWith: 'account',
      note: 'Nutzer:innen beenden den Link selbst.',
    },
    crm_digest_delivery: {
      purpose: 'Schutz vor doppeltem Versand des Wochenüberblicks',
      deletedWith: 'age',
      days: 365,
      after: 'created_at',
    },
    crm_digest_opt_out: {
      purpose: 'Abbestellung des Wochenüberblicks',
      deletedWith: 'account',
    },
  },
})
