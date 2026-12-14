# Layer `platform` – Plattformbetrieb (Super-Admin, I8)

Betreiber:innen der Plattform legen Organisationen an, benennen sie um, laden Admins ein und
löschen Organisationen mit allen Daten. Entscheidung und Begründung: ADR 0024.

## Zugang

- **Wer betreibt:** Tabelle `platform_operator` (Kern). Vergeben und entziehen nur auf dem Server als
  Datenbank-Owner: `pnpm platform:operator list | add <email> [--create "<Name>"] | remove <email>`.
  Die Laufzeitrolle liest nur die eigene Zeile und kann keine schreiben (RLS + `revoke`).
- **Zwei-Faktor-Anmeldung ist Pflicht** (`definePlatformHandler`); ohne sie zeigt `/plattform` nur
  die Einrichtung.
- Betreiber:innen brauchen **keine Mitgliedschaft**: Die Anmeldung führt sie dann direkt nach
  `/plattform` (`no_membership` mit `platform: true`). Sind sie zugleich Mitglied, verlinkt die
  Kopfzeile den Plattformbetrieb.
- Demo: `betrieb@plattform.example` (Robin Engel) mit dem Demo-Passwort.

## Was Betreiber:innen sehen und tun

- Liste aller Organisationen über die Funktion `app_platform_organizations()` – nur Name, Kennung,
  Anlagedatum und **Anzahlen** (Personen, Admins, Teams, offene Admin-Einladungen), keine Inhalte,
  keine Personen.
- Jede Aktion öffnet die Mandanten-Transaktion genau der betroffenen Organisation
  (`withTenant` mit der Betreiber:in als Person) und schreibt ins Protokoll der Organisation
  (`platform.*`) und ins Plattformprotokoll `platform_audit_log`.
- **Anlegen:** Organisation, Startdaten aller Module über `registerOrganizationSetup` (Kern:
  Erscheinungsbild und Betreuungsphasen; Readiness: Standardmodell), Einladung der ersten
  Administrator:in (`insertInvitation` aus `admin`).
- **Löschen:** Bestätigung durch Eingabe des Namens; Kaskade über `organization_id`, danach die
  Dateien (`deleteOrganizationFiles`, alle Schlüssel mit der Organisations-ID als Präfix) und die
  Konten von Personen ohne andere Organisation (wie I9). Betreiber:innen behalten ihr Konto.
- **Umzug (M14, ADR 0027):** Wartungsmodus (`middleware/maintenance.ts` sperrt schreibende Aufrufe,
  Jobs pausieren) und verschlüsselte Komplettsicherung als Download (`export.post.ts`, Format in
  `services/migration-archive.ts`). Auf dem neuen Server spielt `/umzug` sie ein
  (`import.put.ts`, nur ohne Konten und mit `MIGRATION_IMPORT_TOKEN`). Ablauf in `docs/betrieb.md`.

## Datenmodell

| Tabelle              | Zweck                                                                       |
| -------------------- | --------------------------------------------------------------------------- |
| `platform_operator`  | (Kern) Wer die Plattform betreibt                                           |
| `platform_audit_log` | Protokoll des Plattformbetriebs, plattformweit, ohne RLS (wie `backup_run`) |
| `platform_state`     | Eine Zeile: Wartungsmodus an/aus (Umzug), ohne RLS                          |

## Offene Punkte

- Organisation vorübergehend sperren statt löschen.
- Anzeige der Plattformrolle in der Datenauskunft der Betreiber:innen (heute aus der Datenbank).
- Pflicht zur Zwei-Faktor-Anmeldung je Organisation (Admins, Beratung) – BACKLOG.
