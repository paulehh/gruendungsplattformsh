# Modul `transfer` – Datenexport und Datenauskunft

**Status:** aktiv seit Session 7 (J3, J4). Entscheidungen: ADR 0021. Nicht abschaltbar: Die
Datenauskunft ist eine gesetzliche Pflicht.

Das Modul stellt Daten als Paket zusammen: das **Datenpaket eines Gründungsteams** (J4) und die
**Datenauskunft über eine Person** nach Art. 15 DSGVO (J3). Die Daten liefern die Fachmodule selbst
über den Erweiterungspunkt `registerExportSource`; `transfer` kennt keine fremden Tabellen.

## Oberflächen

- **`/datenexport`** – Gründer:innen laden das Paket ihres Teams herunter, das Beratungsteam wählt ein
  Team. Vor dem Download zeigt eine Tabelle, welche Bereiche mit wie vielen Einträgen enthalten sind.
- **`/admin/datenauskunft`** – Admins wählen eine Person der Organisation (auch deaktivierte) und
  laden die Auskunft herunter. Ein Hinweis erinnert daran, die Inhalte vor der Herausgabe auf Rechte
  Dritter zu prüfen (Art. 15 Abs. 4 DSGVO).

## Rechte

| Aktion                        | Bedeutung                                     | Regel                      |
| ----------------------------- | --------------------------------------------- | -------------------------- |
| `transfer.team_export.run`    | Datenpaket eines Gründungsteams herunterladen | `rules.advisorsAndOwnTeam` |
| `transfer.subject_access.run` | Datenauskunft über eine Person erstellen      | `rules.adminOnly`          |
| `transfer.import.run`         | Daten importieren (vorgesehen, noch ohne API) | `rules.adminOnly`          |

## Paket

Ein ZIP, das auf Anfrage erzeugt und sofort ausgeliefert wird – nichts davon wird gespeichert. Jeder
Download steht im Protokoll (`transfer.subject_access.created`, `transfer.team_export.created`).

| Datei                      | Inhalt                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| `LIESMICH.txt`             | Wer, wann, von wem; Bereiche mit Anzahl; bei der Auskunft die Angaben nach Art. 15 Abs. 1 |
| `daten.xlsx`               | Blatt „Übersicht“ und ein Blatt je gefülltem Bereich (Datum, Zeit, Euro typisiert)        |
| `daten.json`               | Format `gruendungsplattform.export`, Version 1; Beträge in Euro, Zeiten ISO               |
| `csv/<bereich>.csv`        | Ein CSV je gefülltem Bereich (UTF-8 mit BOM, `;`, Formelschutz)                           |
| `datenschutzerklaerung.md` | Nur in der Auskunft, wenn die Organisation eine hinterlegt hat                            |
| `dateien/…`                | Beigefügte Dateien der Module, z. B. die Finanzplanung als XLSX                           |

## Erweiterungspunkt `registerExportSource`

```ts
// layers/<modul>/server/plugins/data-export.ts
import { registerExportSource } from '#layers/transfer/server/services/sources'
import { crmExportSource } from '../services/data-export'

export default defineNitroPlugin(() => registerExportSource(crmExportSource))
```

Eine Quelle (`server/services/data-export.ts`) liefert:

- `subject(db, ctx, subject)` – alle Daten über die Person, auch aus abgeschalteten Modulen; ruft
  zuerst `assertSubjectAccess(ctx)` auf. Ohne Passwörter, Token-Hashes oder Sitzungs-Tokens.
- `team(db, ctx, teamId)` – nur, was `ctx` lesen darf (eigene Rechteprüfung, z. B. bleiben interne
  Notizen für Gründer:innen draußen). Abgeschaltete Module ruft `transfer` gar nicht erst.
- `subjectColumns` – alle Spalten mit Fremdschlüssel auf `user`, die die Quelle offenlegt.
  `tests/unit/coverage.test.ts` liest alle Schemas und schlägt fehl, sobald eine solche Spalte von
  keiner Quelle abgedeckt ist.
- `auditLabels` – die `audit.actions` des Moduls, damit das Protokoll in der Auskunft lesbare
  Bezeichnungen trägt.

Tabellen haben eine stabile `id` (`<modul>.<bereich>`), einen deutschen Titel aus der `de.json` des
Moduls und typisierte Spalten (`text`, `number`, `money` in Cent, `date`, `datetime`, `boolean`).

## Code

- `server/services/sources.ts` – Registry, Typen, `collectSubject`, `collectTeam`.
- `server/services/package.ts` – `buildPackage` (ZIP, XLSX, CSV, JSON, LIESMICH) und `summarize`.
- `server/services/builtin-sources.ts` – Kern-Daten (Konto, Anmeldungen, Sitzungen, Mitgliedschaft,
  Teams, Aufgaben, Einladungen, Protokoll).
- `server/services/subject-access.ts`, `team-export.ts` – Auswahl, Vorschau, Paket, Protokoll.

## Offene Punkte

- Listenexporte im CRM (J1) und Import (J2).
- Export der ganzen Organisation (K3).
