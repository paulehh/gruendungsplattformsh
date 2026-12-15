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
    'core.account.manage': {
      rule: rules.everyone,
      description: 'Eigenes Konto: Name, Passwort, Zwei-Faktor-Anmeldung, Organisation wechseln',
    },
    'core.team.read': {
      rule: rules.advisorsAndOwnTeam,
      description: 'Gründungsteams ansehen (Gründer:innen: nur das eigene Team)',
    },
    'core.team.manage': {
      rule: rules.advisorsOnly,
      description:
        'Gründungsteams anlegen, bearbeiten, archivieren, Phasen zuordnen und Links zu Dateien des Teams pflegen',
    },
    'core.teamModule.manage': {
      rule: rules.advisorsOnly,
      description:
        'Zuschaltbare Module je Gründungsteam ein- und ausschalten (die Beratung sieht immer alle)',
    },
    'core.team.delete': {
      rule: rules.adminOnly,
      description: 'Archivierte Gründungsteams mit allen Daten und Dateien endgültig löschen',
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
      description:
        'Aufgaben bearbeiten und Links zu Dateien ergänzen (Gründer:innen: Status melden, Links ergänzen, eigene Aufgaben ändern)',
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
    {
      id: 'team-links',
      component: 'CoreTeamLinksWidget',
      order: 29,
      audience: 'founder',
      permission: 'core.team.read',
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
  retention: {
    organization: {
      purpose: 'Organisation (Mandant): Name und Kennung',
      deletedWith: 'organization',
      note: 'Löschen der ganzen Organisation durch den Betrieb (Super-Admin, I8, offen); alle Tabellen hängen per Kaskade daran.',
    },
    organization_branding: {
      purpose: 'Logo, Primärfarbe, Impressum und Datenschutzerklärung',
      deletedWith: 'organization',
      note: 'Admins ersetzen oder entfernen das Logo.',
    },
    organization_module: {
      purpose: 'Ein- und ausgeschaltete Module',
      deletedWith: 'organization',
    },
    user: {
      purpose: 'Konto einer Person: Name und E-Mail-Adresse',
      deletedWith: 'account',
      note: 'Admins entfernen Personen (I9): Gehört die Person danach keiner Organisation mehr an, wird das Konto gelöscht.',
    },
    account: {
      purpose: 'Anmeldedaten (Passwort-Hash)',
      deletedWith: 'account',
    },
    two_factor: {
      purpose: 'Zwei-Faktor-Anmeldung: Schlüssel der App und Backup-Codes (verschlüsselt)',
      deletedWith: 'account',
      note: 'Abschalten der Zwei-Faktor-Anmeldung löscht den Eintrag sofort.',
    },
    platform_operator: {
      purpose: 'Wer die Plattform betreibt und Organisationen verwaltet (Super-Admin)',
      deletedWith: 'account',
      note: 'Vergeben und entzogen nur auf dem Server (`pnpm platform:operator`).',
    },
    session: {
      purpose: 'Angemeldete Sitzungen',
      deletedWith: 'age',
      days: 30,
      after: 'expires_at',
      global: true,
      note: 'Abmelden beendet die Sitzung sofort.',
    },
    verification: {
      purpose: 'Tokens für Bestätigung und Passwort-Rücksetzung',
      deletedWith: 'age',
      days: 30,
      after: 'expires_at',
      global: true,
    },
    membership: {
      purpose: 'Rolle und Status einer Person in der Organisation',
      deletedWith: 'account',
      note: 'Admins deaktivieren Mitgliedschaften oder entfernen die Person ganz (I9).',
    },
    invitation: {
      purpose: 'Einladungen in die Organisation',
      deletedWith: 'age',
      days: 90,
      after: 'expires_at',
      note: 'Admins widerrufen offene Einladungen.',
    },
    audit_log: {
      purpose: 'Protokoll sicherheitsrelevanter Aktionen (nur Verweise, keine Inhalte)',
      deletedWith: 'age',
      days: 1095,
      after: 'created_at',
    },
    team: {
      purpose: 'Gründungsteam mit Stammdaten',
      deletedWith: 'team',
      note: 'Admins löschen archivierte Teams mit allen Daten und Dateien.',
    },
    team_member: {
      purpose: 'Zugehörigkeit einer Person zu einem Team',
      deletedWith: 'team',
      note: 'Auch mit dem Konto.',
    },
    team_module: {
      purpose: 'Für ein Gründungsteam freigeschaltete Module',
      deletedWith: 'team',
      note: 'Ausschalten löscht den Eintrag sofort.',
    },
    team_phase: {
      purpose: 'Betreuungsphasen der Organisation',
      deletedWith: 'organization',
    },
    university: {
      purpose: 'Hochschulen der Organisation',
      deletedWith: 'organization',
    },
    task: {
      purpose: 'Aufgaben eines Teams',
      deletedWith: 'team',
      note: 'Einzeln löschbar.',
    },
    link: {
      purpose: 'Links zu Dateien an Teams und Aufgaben: Titel und Adresse, kein Inhalt',
      deletedWith: 'parent',
      note: 'Gelöscht mit dem Team bzw. der Aufgabe; einzeln entfernbar (Gründer:innen nur eigene Links).',
    },
  },
})
