# Modul `transfer` – Import und Export

**Status:** in Vorbereitung, eingeplant für Session 7 (siehe `BACKLOG.md`).

Daten als CSV, XLSX oder JSON ein- und ausführen – einschließlich der Datenauskunft nach DSGVO.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/admin/import-export`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Export von Teams, Personen, Terminen und Aufgaben als CSV, XLSX oder JSON
- Import von CRM-Daten mit Vorschau und Fehlerbericht
- Export je Gründungsteam
- Datenauskunft: alle Daten einer Person als Paket (DSGVO Art. 15)
- Bereits vorhanden: Import in die Wissensdatenbank

## Rechte (bereits registriert)

| Aktion                        | Bedeutung                              | Regel                |
| ----------------------------- | -------------------------------------- | -------------------- |
| `transfer.export.run`         | Daten der Organisation exportieren     | `rules.advisorsOnly` |
| `transfer.import.run`         | Daten importieren                      | `rules.adminOnly`    |
| `transfer.subject_access.run` | Datenauskunft für eine Person erzeugen | `rules.adminOnly`    |

## Datenmodell-Entwurf

```mermaid
erDiagram
  ORGANIZATION ||--o{ TRANSFER_JOB : hat
  USER ||--o{ TRANSFER_JOB : "Auskunft über"
  TRANSFER_JOB { enum kind enum format text scope enum status text file_key }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Jedes Modul liefert einen eigenen Export-Baustein (Registry wie bei den KI-Kontextquellen).
- Aufbewahrung und automatische Löschung erzeugter Dateien.
- XLSX-Bibliothek auswählen und lokal bündeln.
