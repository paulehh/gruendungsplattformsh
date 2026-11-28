# Modul `backup` – Backup und Wiederherstellung

**Status:** in Vorbereitung, eingeplant für Session 7 (siehe `BACKLOG.md`).

Automatische Sicherungen von Datenbank und Dateien, dokumentierte Wiederherstellung und Export je Organisation.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/admin/backup`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Zeitgesteuerte Sicherung von PostgreSQL und Dateispeicher als Hintergrundjob
- Übersicht der Sicherungen mit Status und Größe
- Getesteter Wiederherstellungsprozess mit Anleitung
- Export aller Daten einer Organisation
- Bereits vorhanden: Kommandozeilen-Skripte „pnpm backup“ und „pnpm restore“

## Rechte (bereits registriert)

| Aktion              | Bedeutung                                            | Regel             |
| ------------------- | ---------------------------------------------------- | ----------------- |
| `backup.run.read`   | Sicherungen und deren Status ansehen                 | `rules.adminOnly` |
| `backup.run.manage` | Sicherung anstoßen und Organisations-Export erzeugen | `rules.adminOnly` |

## Datenmodell-Entwurf

```mermaid
erDiagram
  ORGANIZATION ||--o{ BACKUP_RUN : protokolliert
  BACKUP_RUN { enum kind enum status bigint size_bytes text location timestamptz started_at timestamptz finished_at }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Trennung: Plattform-Backup (Betrieb) gegenüber Organisations-Export (Fachfunktion).
- Verschlüsselung und Aufbewahrungsfristen der Sicherungen.
- Regelmäßiger Restore-Test als CI-Job.
