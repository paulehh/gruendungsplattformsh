# Session 8 – Userverwaltung

- **Datum:** 2026-11-29
- **Ziel:** Epic I (Userverwaltung): Passwort-Reset (I4), Zwei-Faktor-Anmeldung (I5), SSO (I6),
  Organisationswechsel (I7), Plattformbetrieb/Super-Admin (I8), Personen entfernen und Einladungen
  erneut senden (I9). SSO ist auf Session 9 verschoben (siehe unten).

## Erledigt

- **I4 – Passwort vergessen und „Mein Konto“:** `/passwort-vergessen` und `/passwort-neu` über
  Better Auth; Link eine Stunde gültig, Mailtext aus der `de.json` des Kerns, gleiche Antwort für
  unbekannte Adressen, Versand ohne Warten (keine Zeitunterschiede). Nach dem Zurücksetzen enden alle
  Sitzungen. `/konto`: Name, Passwort ändern (optional andere Geräte abmelden), Organisationen,
  Zwei-Faktor-Anmeldung. Better-Auth-Pfade für Registrierung, E-Mail-Wechsel, Profiländerung und
  Selbstlöschung sind abgeschaltet; das Konto ändern eigene Endpunkte unter `/api/account`.
  Fehlercodes von Better Auth übersetzt der Client als `errors.auth_<code>`.
- **I7 – Organisation wechseln:** Funktion `app_user_organizations()` (SECURITY DEFINER, nur für
  `app.user_id`) liefert die Namen aller eigenen Organisationen; Auswahl in der Kopfzeile und unter
  „Mein Konto“, das Cookie `gp_org` wird bei jeder Anfrage gegen die Mitgliedschaften geprüft.
  Demo-Person Jana Krüger gehört zu Nordstadt und Südhafen.
- **I9 – Personen entfernen, Einladungen erneut senden (ADR 0023):** Die Fremdschlüssel auf `user`
  sind die Regel – `cascade` löscht, `set null` anonymisiert, nur in der betroffenen Organisation,
  aus dem Datenbankkatalog gelesen (neue Module ohne Registrierung abgedeckt). Konto weg, wenn keine
  Organisation bleibt. Schutz der letzten Admin und vor Selbstentfernung; Bestätigung mit dem Namen;
  Deaktivieren beendet die Sitzungen. Einladungen erneut senden: neuer Link, alter ungültig.
- **I5 – Zwei-Faktor-Anmeldung:** Better-Auth-Plugin `twoFactor` (TOTP); Einrichtung mit QR-Code
  (`UiQrCode`, `uqr`, im Browser erzeugt) und Schlüssel zum Abtippen, zehn Backup-Codes (Download als
  Textdatei), neue Codes, Ausschalten – jeweils mit Passwort. Anmeldeschritt
  `/anmeldung/zweiter-faktor` mit Backup-Code und „Gerät 30 Tage vertrauen“. App-Schlüssel und
  Backup-Codes verschlüsselt (Backup-Codes erst nach Prüfung umgestellt, siehe unten).
- **I8 – Plattformbetrieb (ADR 0024), Layer `platform`:** Betreiber:innen in `platform_operator`,
  vergeben nur per `pnpm platform:operator` als Owner; Zwei-Faktor-Pflicht; keine Mitgliedschaft
  nötig (Anmeldung führt direkt nach `/plattform`). Liste aller Organisationen nur mit Anzahlen
  (`app_platform_organizations()`), Anlegen mit Startdaten über den neuen Erweiterungspunkt
  `registerOrganizationSetup` (Kern: Erscheinungsbild, Betreuungsphasen; Readiness: Standardmodell)
  und Einladung der ersten Admin, Umbenennen, Admin einladen, Löschen mit Dateien und verwaisten
  Konten. Jede Aktion in `withTenant` der einen Organisation, protokolliert dort und in
  `platform_audit_log`. Demo: `betrieb@plattform.example`.
- **T9 erledigt:** Einladungs- und Passwort-Mails lesen ihre Texte aus der `de.json`.
- **Doku:** ADR 0023 und 0024, `docs/betrieb.md` (erste Organisation), `docs/domain.md` (Glossar,
  Regeln 29–30), `docs/retention.md`, `docs/permissions.md`, READMEs von `admin` und `platform`,
  `AGENTS.md`, `BACKLOG.md`, `CHANGELOG.md`.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 331 Unit-Tests (Session 7: 323) – neu: Fehlercodes, Konto-Schemas, Kennung einer Organisation                                                              |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 287 Tests (Session 7: 267) – neu: Organisationen einer Person, Konto, Personen entfernen, Plattformbetrieb (Rolle nicht schreibbar, Liste, Anlegen …)      |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 52 Tests in 3,4 min (Session 7: 45) – neu: Passwort vergessen, Konto, Organisationswechsel, 2FA mit Backup-Code, Personen entfernen, Plattformbetrieb; axe |
| Von Hand                                                    | `pnpm platform:operator list/add/remove`; Screenshots von Konto, 2FA-Einrichtung (Desktop, Mobil), zweitem Anmeldeschritt und Plattformbereich                   |

Durchgeklickt (Playwright gegen den Dev-Server): Gründer (Passwort vergessen, Konto, 2FA), Jana
(Organisationswechsel), Admin (Entfernen, erneut einladen; kein Zugang zu `/plattform`),
Betreiber:in (2FA einrichten, anlegen, umbenennen, löschen, Protokoll).

## Entscheidungen

- **ADR 0023:** Entfernen über die Fremdschlüssel-Regeln statt einer Registry je Modul.
- **ADR 0024:** Plattformbetrieb ohne Mitgliedschaft und ohne Einblick in Inhalte; Vergabe nur auf
  dem Server; 2FA-Pflicht; doppeltes Protokoll; keine Impersonation.
- **Personen ohne Passwort (SSO)** sehen statt der 2FA-Einrichtung einen Hinweis – das regelt der
  Identity Provider.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **Backup-Codes im Klartext:** Better Auth speichert sie standardmäßig als JSON; aufgefallen beim
  Abgleich mit dem Löschkonzept-Text („verschlüsselt“) – jetzt `storeBackupCodes: 'encrypted'`.
- **Rate-Limit des 2FA-Plugins** (3 Versuche in 10 s) hätte Browser-Tests und Tippfehler bestraft –
  eigene Regel für `/two-factor/*`; falsche Codes sperren den Schritt trotzdem.
- **Backup-Codes verschwanden** im Plattformbereich direkt nach der Einrichtung, weil die Seite in den
  freigeschalteten Zustand sprang und die Karte neu aufbaute – eine Karteninstanz außerhalb der
  Verzweigungen; der Browser-Test prüft das.
- **axe:** Der Konto-Link in der Kopfzeile hatte ein `aria-label`, das nicht mit dem sichtbaren Text
  begann (SC 2.5.3) – sichtbarer Text plus `kern-sr-only`.
- **Testhelfer `signOut`** traf auch „Andere Geräte abmelden“ – exakter Name.
- **Globale Tabellen mit Personenbezug** (`platform_*`) ließ der Test zu ADR 0023 zu Recht nicht
  durch – Liste der globalen Tabellen ergänzt; Betreiber:innen behalten ihr Konto beim Entfernen.

## Offen / bekannte Lücken

- **I6 SSO** (OIDC; SAML/Shibboleth über einen Broker) – verschoben auf Session 9, braucht einen
  Test-Identity-Provider und eine Zuordnung Provider → Organisation ohne Selbstregistrierung.
- **I10** Zwei-Faktor-Pflicht je Organisation, **I11** Organisation sperren statt löschen.
- Die Datenauskunft zeigt Plattformaktionen nur für die eigene Organisation; die Plattformrolle
  selbst beantwortet der Betrieb aus der Datenbank.
- Weiterhin offen: J2, K3 (Teil 2), O9, O16, B5, B7, C4–C6, G5–G8, H15–H17, T15, T17, T18, O1, O14,
  O15.

## Arbeitsweise in dieser Session

Nacheinander, ohne parallele Agents; ein Commit je Story (I4, I7, I9, I5, I8) plus Doku. Der Kontext
wurde zweimal zusammengefasst. Neue Browser-Specs liefen zuerst gegen den Dev-Server, danach im
vollständigen Lauf gegen den Produktions-Build.

## Nächster Schritt (Empfehlung für Session 9)

1. **I6 SSO** per OIDC (Better Auth `genericOAuth`), Anbieter per ENV, Zuordnung zu Organisationen,
   Anmeldung nur mit Einladung; SAML/Shibboleth über einen Broker (Keycloak/SATOSA) als ADR; ein
   Test-IdP im Docker-Compose.
2. Danach **I10** und die Härtung (BITV-Prüfung, Monitoring).
