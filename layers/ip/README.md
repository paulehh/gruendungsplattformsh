# Modul `ip` – Gewerbliche Schutzrechte

**Status:** aktiv seit Session 3 (Stories E1–E4 in `BACKLOG.md`), abschaltbar je Organisation.

Patente, Gebrauchsmuster, Marken und Designs eines Gründungsvorhabens – mit Status, Fristen und
Erinnerungen, Kosten, Dokumenten und Notizen zur Handlungsfreiheit (Freedom to operate, FTO).

## Datenmodell

| Tabelle                | Zweck                                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ip_right`             | Schutzrecht eines Teams: Art, Status, Bezeichnung, Anmelder:in, Amt, Aktenzeichen, Anmelde-/Prioritäts-/Offenlegungs-/Erteilungstag, Kosten (`numeric(12,2)`), Notizen, FTO-Notizen |
| `ip_deadline`          | Frist eines Schutzrechts: Bezeichnung, Fälligkeit, Notiz, Erinnerungsstufen (`reminder_days`, Tage vorher), erledigt                                                                |
| `ip_deadline_reminder` | Versandte Erinnerungsstufe je Frist; eindeutig `(deadline_id, days_before)` – verhindert Doppelversand                                                                              |
| `ip_document`          | Dokument eines Schutzrechts: Name, Speicherschlüssel, geprüfter Typ, Größe, hochgeladen von/am                                                                                      |

Alle Tabellen haben `organization_id` und `tenantIsolation`. Löschen eines Schutzrechts löscht Fristen,
Erinnerungen und Dokumente (Kaskade); die Dateien entfernt der Handler nach dem Commit.

```mermaid
erDiagram
  team ||--o{ ip_right : hat
  ip_right ||--o{ ip_deadline : Fristen
  ip_deadline ||--o{ ip_deadline_reminder : "versandte Stufen"
  ip_right ||--o{ ip_document : Dokumente
```

Arten: `patent`, `utility_model`, `trademark`, `design`. Status: `idea`, `in_preparation`, `filed`,
`published`, `granted` (aktiv sind `filed`, `published`, `granted`) sowie die abgeschlossenen
`rejected`, `withdrawn`, `lapsed` – deren Fristen erscheinen nirgends mehr und lösen keine
Erinnerung aus.

## Rechte

| Aktion            | Bedeutung                                          | Regel                      |
| ----------------- | -------------------------------------------------- | -------------------------- |
| `ip.right.read`   | Schutzrechte, Fristen, Dokumente eines Teams sehen | `rules.advisorsAndOwnTeam` |
| `ip.right.manage` | Schutzrechte, Fristen und Dokumente pflegen        | `rules.advisorsAndOwnTeam` |

Fremde Organisation → 404 (`ip_right_not_found`, `ip_deadline_not_found`, `ip_document_not_found`),
anderes Team derselben Organisation → 403.

## API (`/api/ip`)

| Methode und Pfad              | Zweck                                                                    |
| ----------------------------- | ------------------------------------------------------------------------ |
| `GET rights`                  | Übersicht: `page`, `teamId`, `kind`, `status`, `q` (Titel, Aktenzeichen) |
| `POST rights`                 | Schutzrecht erfassen (`teamId`, `kind`, `title`, `status`)               |
| `GET/PATCH/DELETE rights/:id` | Detail mit Fristen und Dokumenten / Stammdaten und FTO / löschen         |
| `POST rights/:id/deadlines`   | Frist eintragen                                                          |
| `PATCH/DELETE deadlines/:id`  | Frist ändern (neues Datum setzt die Erinnerungen zurück), erledigen      |
| `GET deadlines`               | Offene Fristen der nächsten `days` Tage inkl. überfälliger               |
| `POST rights/:id/documents`   | Upload (`multipart/form-data`, Feld `file`)                              |
| `GET/DELETE documents/:id`    | Download (immer als Anhang) / löschen                                    |
| `GET teams/:teamId`           | Team-Reiter und Teamseite: Schutzrechte und Fristen der nächsten 90 Tage |

## Fachlogik

- **Typische Fristen** (`suggestDeadlines` in `shared/rights.ts`) aus Anmelde- bzw. Prioritätstag:
  Prioritätsjahr (Patent, Gebrauchsmuster 12 Monate; Marke, Design 6 Monate), Eintritt in die
  nationale Phase (PCT, 30 Monate), Prüfungsantrag beim DPMA (7 Jahre), Verlängerung (Marke 10 Jahre,
  Design 5 Jahre). Monatsenden werden gekappt (31. 8. + 6 Monate = 28. 2.). Die Oberfläche kennzeichnet
  sie als Orientierung (offene Frage O10).
- **Erinnerungen:** Stufen 60, 30, 14, 7, 1 und 0 Tage vorher (Standard 30 und 7). Der Job
  `ip.deadline-reminders` (täglich 7:00, `server/plugins/jobs.ts`) sendet je Team eine Mail an die
  aktiven Teammitglieder und die zuständige Beratung – mit der jeweils dringendsten erreichten Stufe,
  ohne die Bezeichnung des Schutzrechts. Jede Stufe wird vor dem Versand beansprucht und wieder
  freigegeben, wenn keine Mail zugestellt wurde; der Job wirft dann und pg-boss wiederholt ihn.
  Mailtexte stehen unter `ip.mail.reminder` in `de.json`.
- **Dokumente:** bis 20 MB, höchstens 50 je Schutzrecht. Der Typ wird am Inhalt erkannt (PDF, PNG,
  JPEG; DOCX/XLSX/PPTX/ODT/ODS/ODP als ZIP mit passender Endung) – HTML, SVG und Skripte werden
  abgelehnt. Download immer mit `Content-Disposition: attachment`, geprüftem Typ und `nosniff`. Speicher
  `ip/<rightId>/<uuid>` mit Organisationspräfix.

## Erweiterungspunkte anderer Module (ADR 0013)

`server/services/integrations.ts`, registriert in `server/plugins/integrations.ts`:

- **Kalender (crm):** Fristen als ganztägige Einträge im Kalender und im iCal-Abo.
- **Reifegrad (readiness):** Hinweis neben der Dimension mit dem Schlüssel `ip` – Anzahl, aktive
  Schutzrechte, nächste Frist, Link.
- **KI-Assistent (assistant):** Schutzrechte und anstehende Fristen als Datenklasse
  `ip_confidential`, nur mit Opt-in des Teams für den Bereich „Schutzrechte“ (`ip`).

## Oberfläche

- `/schutzrechte` – Beratungsteam: Tabelle aller Teams mit Filtern (Team, Art, Status, Suche) und
  Fristen der nächsten 90 Tage. Gründer:innen mit einem Team landen direkt bei ihrem Team.
- `/schutzrechte/:teamId` – Schutzrechte eines Teams, nächste Fristen, Hinweis „Erst anmelden, dann
  veröffentlichen“.
- `/schutzrechte/:teamId/:rightId` – Stammdaten, Fristen mit typischen Fristen zum Übernehmen,
  Dokumente, FTO-Notizen, Löschen.
- Team-Reiter „Schutzrechte“ und Start-Widget „Nächste Schutzrechtsfristen“.

## Tests

- `tests/unit/rights.test.ts` – Fristzustände, Erinnerungsstufen, typische Fristen, Dateityp,
  Dateinamen, Schemas, Mailtext.
- `tests/integration/ip.test.ts` – RLS, Rollen (403/404), Fristen und Rücksetzen der Erinnerungen,
  Dokumente und Limit, Kalender/Reifegrad/KI-Quellen, Modul-Schalter, Erinnerungsjob (einmal je Stufe,
  Freigabe bei Fehlern, deaktivierte Mitgliedschaften).
- `e2e/tests/ip.spec.ts` – Team erfasst ein Schutzrecht, übernimmt eine typische Frist, lädt ein
  Dokument hoch; Beratung filtert; Kalender und iCal-Abo.

## Offene Punkte

- Jahres- und Verlängerungsgebühren planen (E5), Erinnerungen abbestellen (E6).
- Rollen innerhalb des Teams: Wer darf vertrauliche FTO-Notizen sehen (E7)?
- Virenprüfung der Uploads (M10).
- Anbindung an Patentregister (DPMAregister, Espacenet) als spätere Ausbaustufe.
