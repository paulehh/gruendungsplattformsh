# Modul `backup` – Sicherungen

**Status:** aktiv seit Session 7 (K2, K3). Entscheidungen: ADR 0022. Betrieb: `docs/betrieb.md`.

Die Plattform wird täglich außerhalb der Anwendung gesichert (`pnpm backup` als Zeitplan des
Betriebs, verschlüsselt mit gpg, Aufbewahrung `BACKUP_KEEP_DAYS`). Das Skript schreibt jeden Lauf in
die Tabelle `backup_run`; Admins sehen unter **`/admin/backup`** den Stand und die letzten 30 Läufe.

## Rechte

| Aktion            | Bedeutung                                               | Regel             |
| ----------------- | ------------------------------------------------------- | ----------------- |
| `backup.run.read` | Stand und Verlauf der Sicherungen der Plattform ansehen | `rules.adminOnly` |

## Datenmodell

```mermaid
erDiagram
  BACKUP_RUN { text name enum status bigint database_bytes bigint files_bytes boolean encrypted int keep_days text error_code timestamptz started_at timestamptz finished_at }
```

`backup_run` hat keine Organisation und keine Row-Level-Security: Eine Sicherung umfasst alle
Organisationen, die Tabelle enthält keine personenbezogenen Daten und keine Speicherorte. Der Löschjob
entfernt Einträge nach einem Jahr.

## Zustand (`shared/backups.ts`)

- **aktuell:** letzte erfolgreiche Sicherung jünger als 26 Stunden
- **veraltet:** älter oder noch keine erfolgreiche Sicherung
- **fehlgeschlagen:** der letzte abgeschlossene Lauf ist gescheitert; ein Lauf, der nach 6 Stunden
  noch „läuft“, gilt als abgebrochen

## Offene Punkte

- Export aller Daten einer Organisation (K3, zweiter Teil): bisher decken Datenpaket je Team (J4),
  Listenexporte (J1) und Datenauskunft (J3) den Bedarf.
- Regelmäßiger Restore-Test als CI-Job (mit M5).
