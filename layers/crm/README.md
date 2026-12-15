# Layer `crm` – CRM des Beratungsteams

Arbeitsoberfläche des Beratungsteams (Gründungsberater:innen und Admins): alle Gründungsteams der
eigenen Organisation als **Tabelle** und **Kanban**, die **Teamdetailseite** mit Reitern, interne
**Notizen**, **Termine/Fristen** mit Kalender sowie **Gesprächsanfragen**.

Gründungsteams, Betreuungsphasen, Hochschulen und Aufgaben gehören zum Kern (`layers/core`), weil
mehrere Module sie brauchen. Dieser Layer ergänzt die CRM-eigenen Tabellen und die Oberfläche.

## Datenmodell

| Tabelle                    | Zweck                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `crm_note`                 | Interne Notiz zu einem Team. Nur Beratungsteam, für Gründer:innen nie sichtbar.                                                       |
| `crm_note_link`            | Link zu einer Datei an einer Notiz (N1): Titel und `https:`-Adresse, geht mit der Notiz.                                              |
| `crm_appointment`          | Termin, Frist oder Veranstaltung. Ohne Team = interner Termin. `visible_to_team` steuert, ob das Team ihn sieht.                      |
| `crm_consultation_request` | Gesprächsanfrage eines Teams (`source`: `manual` oder `assistant`), immer mit einer Aufgabe fürs Beratungsteam gekoppelt (`task_id`). |
| `crm_calendar_feed`        | Persönliches Kalender-Abo je Person und Organisation; nur der SHA-256-Hash des Tokens, Zeitpunkt des letzten Abrufs (ADR 0014).       |
| `crm_digest_delivery`      | Versand des Wochenüberblicks je Person und Woche (eindeutig: nie doppelt).                                                            |
| `crm_digest_opt_out`       | Wer den Wochenüberblick nicht per E-Mail möchte.                                                                                      |

Alle Tabellen haben `organization_id` und eine RLS-Policy (`tenantIsolation`). `crm_calendar_feed` hat
zusätzlich `crm_calendar_feed_token_lookup`: Ohne Mandantenkontext ist nur die Zeile lesbar, deren Hash
in `app.feed_token_hash` steht.

```mermaid
erDiagram
  team ||--o{ crm_note : hat
  crm_note ||--o{ crm_note_link : "Links zu Dateien"
  team ||--o{ crm_appointment : hat
  team ||--o{ crm_consultation_request : stellt
  crm_consultation_request |o--o| task : "erzeugt Aufgabe"
  user ||--o{ crm_note : schreibt
```

## Rechte

| Aktion                                              | Admin | Berater:in | Gründer:in                     |
| --------------------------------------------------- | ----- | ---------- | ------------------------------ |
| `crm.board.read` (Tabelle, Kanban, Teamdetail)      | ja    | ja         | –                              |
| `crm.note.read` / `crm.note.manage`                 | ja    | ja         | –                              |
| `crm.appointment.read`                              | ja    | ja         | eigenes Team, nur freigegebene |
| `crm.appointment.manage`                            | ja    | ja         | –                              |
| `crm.consultation.read` / `crm.consultation.create` | ja    | ja         | eigenes Team                   |
| `crm.consultation.manage`                           | ja    | ja         | –                              |
| `crm.calendar.subscribe` (eigenes Kalender-Abo)     | ja    | ja         | nur für sich selbst            |
| `crm.digest.read` (Wochenüberblick, E-Mail)         | ja    | ja         | –                              |

Teams anlegen, bearbeiten und verschieben sowie Gründer:innen einem Team zuordnen nutzt das
Kern-Recht `core.team.manage` (Admins und Beratung).

## API (`/api/crm`)

| Methode und Pfad                                     | Zweck                                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET teams`                                          | Tabelle: `page`, `pageSize`, `sort`, `order`, `q`, `phaseId`, `status` → `{ items, total }` |
| `POST teams`, `PATCH teams/:id`                      | Team anlegen / bearbeiten                                                                   |
| `POST teams/:id/move`                                | Kanban: `{ phaseId, position }`, nummeriert die Zielphase neu                               |
| `GET board`                                          | Phasen mit Teams in Board-Reihenfolge                                                       |
| `GET meta`                                           | Phasen, Hochschulen, Berater:innen für Auswahlfelder                                        |
| `GET/POST teams/:id/notes`, `DELETE notes/:id`       | Interne Notizen                                                                             |
| `POST/DELETE notes/:id/links[/:linkId]`              | Links zu Dateien an einer Notiz (N1)                                                        |
| `GET teams/:id/members/candidates`                   | Aktive Gründer:innen der Organisation, die noch nicht im Team sind, mit ihren Teams         |
| `POST teams/:id/members`                             | Person nachträglich zuordnen: `{ userId, position? }`; protokolliert                        |
| `PATCH/DELETE teams/:id/members/:userId`             | Rolle im Team ändern (`{ position }`) / Person aus dem Team nehmen (protokolliert)          |
| `GET appointments`                                   | `from`, `to` (Kalendertage, inklusive), `teamId`, `limit`                                   |
| `POST appointments`, `PATCH/DELETE appointments/:id` | Termine verwalten                                                                           |
| `GET consultations`                                  | `status`, `pending=true`, `teamId`                                                          |
| `POST consultations`                                 | Manuelle Gesprächsanfrage                                                                   |
| `PATCH consultations/:id`                            | Status ändern; die gekoppelte Aufgabe folgt                                                 |
| `GET calendar/entries`                               | Einträge anderer Module (z. B. Schutzrechtsfristen): `from`, `to`, `teamId`                 |
| `GET/POST/DELETE calendar/feed`                      | Status des eigenen Abos / Link erstellen bzw. erneuern (einmal angezeigt) / löschen         |
| `GET feed/:token.ics`                                | Öffentlich, ohne Sitzung: iCal-Feed mit den Rechten der Person; sonst immer 404             |
| `GET digest`, `PUT digest/subscription`              | Wochenüberblick der Person / E-Mail an- oder abbestellen (`{ subscribed }`)                 |

## Schnittstelle für andere Module

```ts
// layers/crm/server/services/consultations.ts
createConsultationRequest(db, ctx, { teamId, source: 'assistant' | 'manual', reason, summary })
// → { id, taskId }
```

Der KI-Assistent ruft diese Funktion auf, wenn er eskaliert. Sie prüft `crm.consultation.create` für
das Team und legt zusätzlich eine Aufgabe an (`kind: consultation`, `audience: advisors`,
`sourceType: assistant_escalation` bzw. `manual`), die Gründer:innen nicht sehen.

**Kalenderquellen (ADR 0013):** Module zeigen eigene Daten im Kalender und im iCal-Abo, ohne dass das
CRM ihre Tabellen kennt:

```ts
// layers/crm/server/services/calendar-sources.ts – aus einem Nitro-Plugin des Moduls
registerCalendarSource({ id: 'ip.deadlines', moduleId: 'ip', list(db, ctx, { from, to, teamId }) })
// → CalendarEntryDto[]: ganztägig, mit labelKey (Oberfläche) und feedSummary (iCal)
```

`list` läuft in der Transaktion der Anfrage und muss die Rechte selbst prüfen; Quellen abgeschalteter
Module werden übersprungen.

**Wochenüberblick (H8):** Module melden Fortschritt (Anzahl je Team und Art) und die letzte Aktivität je
Team (für „Stillstand“); Fristen kommen über die Kalenderquellen dazu. Die Bezeichnung
`crm.digest.kinds.<art>` ergänzt das meldende Modul in seiner eigenen `de.json`.

```ts
// layers/crm/server/services/digest.ts – aus einem Nitro-Plugin des Moduls
registerDigestSource({ id: 'readiness.rounds', moduleId: 'readiness', progress(db, ctx, since), lastActivity(db, ctx) })
```

Heute melden `readiness` (abgegebene Bewertungen, abgeschlossene Runden) und `ip` (erfasste
Schutzrechte). Der Job `crm.weekly-digest` (montags 7:00) baut den Überblick je Person mit deren
eigenem Kontext (`buildContextForUser`) und schickt ihn an Admins und Berater:innen ohne Abmeldung –
nur Zahlen und ein Link, keine Teamnamen. Leere Überblicke werden nicht verschickt.

## Oberfläche

- `/teams` – Tabelle (TanStack Table v9: Spaltenmodell, Sortierung, Spalten ein-/ausblenden; Daten,
  Sortierung und Blättern kommen vom Server) und Kanban. Ansicht steht in der URL (`?ansicht=kanban`).
- Kanban ist auf drei Wegen bedienbar: Ziehen mit der Maus, Auswahlfeld „Phase ändern“ je Karte
  (Alternative ohne Ziehen, WCAG 2.5.7) und Tastatur (Schaltfläche „Verschieben“, Pfeiltasten,
  Eingabe/Leertaste, Escape). Änderungen werden sofort angezeigt und bei Fehlern zurückgerollt. Das
  Board selbst ist `UiKanban` aus dem UI-Layer; `CrmKanban` liefert Spalten, Karteninhalt und Speichern.
- `/teams/:id` – Reiter aus der Modul-Registry (`teamTabs`). Dieser Layer liefert Übersicht, Notizen
  und Termine; weitere Module hängen eigene Reiter an. Aktiver Reiter steht in der URL (`?tab=`).
  In der Übersicht ordnet das Beratungsteam Gründer:innen der Organisation dem Team zu, ändert ihre
  Rolle im Team oder nimmt sie heraus (`CrmTeamMemberDialog.vue`); die Rechte gelten sofort.
- `/kalender` – eigene Monatsansicht als Tabelle (Montag zuerst) plus Liste; für Gründer:innen nur
  lesend. Monat steht in der URL (`?monat=2026-11`). Einträge anderer Module (Fristen) stehen als
  Links mit gestricheltem Rahmen in den Tagen und in einer eigenen Liste. Darunter das persönliche
  Kalender-Abo (`CrmCalendarFeed.vue`).
- `/anfragen` – Gesprächsanfragen bearbeiten.
- `/wochenueberblick` – Fortschritt der letzten sieben Tage, Teams ohne Aktivität seit drei Wochen,
  offene Anfragen, Termine und Fristen der nächsten 14 Tage; E-Mail an- und abbestellen.
- Startseiten-Karten: offene Gesprächsanfragen (Beratungsteam), nächste Termine (alle), „Gespräch
  anfragen“ (Gründer:innen).

Zeitangaben werden unabhängig von Server- und Browser-Zeitzone in `Europe/Berlin` dargestellt und
eingegeben (`shared/calendar.ts`, Tagesfunktionen in `layers/core/shared/time.ts`).

## Tests

- `tests/unit/kanban.test.ts`, `tests/unit/calendar.test.ts`, `tests/unit/ical.test.ts` – reine Logik
  (iCal: Maskierung, Zeilenumbruch nach 75 Byte, ganztägige Einträge).
- `tests/integration/crm.test.ts` – gegen echtes PostgreSQL mit der Laufzeitrolle: RLS der CRM-Tabellen,
  Notizen für Gründer:innen gesperrt, Sichtbarkeit von Terminen, Gesprächsanfrage erzeugt interne
  Aufgabe, Tabelle/Kanban, fremde Organisation → „nicht gefunden“.
- `tests/unit/digest.test.ts`, `tests/integration/digest.test.ts` – Stillstand ab genau drei Wochen,
  E-Mail nur mit Zahlen, Inhalt je Person, Quellen anderer Module, Versand genau einmal, Wiederholung
  nach Fehler, Abmeldung.
- `tests/integration/calendar-feed.test.ts` – Token nur als Hash, Erneuern und Löschen mit Protokoll,
  die Lookup-Policy zeigt genau eine Zeile, deaktivierte Mitgliedschaft, Inhalt je Rolle.
- `tests/integration/team-members.test.ts` – nachträgliche Zuordnung: nur aktive Gründer:innen der
  eigenen Organisation, Zugriff gilt sofort und endet mit dem Herausnehmen, Protokoll, Gründer:innen
  dürfen nichts ändern, fremde Organisation → „nicht gefunden“.

## Offene Punkte

- Erinnerungen an Termine per E-Mail (Jobs gibt es seit Session 3).
- Wochenüberblick: Zeitraum und Stillstands-Schwelle sind fest (7/21/14 Tage); „Fortschritt“ zählt nur
  Ereignisse, Reifegrad-Stufenwechsel fehlen noch.
- Kalender-Abo nur für einzelne Teams oder nur für Fristen; Termine im Abo mit Zeitzone statt UTC.
- **Personen/Kontakte** ohne Benutzerkonto (`crm_person`) und Pflege der **Hochschulen** und
  **Betreuungsphasen** in einer Admin-Maske; bisher kommen sie nur aus den Seed-Daten.
- **Gespeicherte Spaltenkonfiguration**: die Auswahl liegt derzeit nur im `localStorage` des Browsers,
  nicht am Konto; gespeicherte Filter/Ansichten fehlen.
- **Termine für alle Teams** (Veranstaltungen): ein Termin gehört bisher zu genau einem Team oder ist
  intern.
- Kalender: Wochen- und Tagesansicht, Verschieben per Ziehen, Serientermine.
- Tabellenspalte „Readiness-Status“ – braucht einen Erweiterungspunkt, damit das CRM nicht vom
  Readiness-Modul abhängt.
- Notizen bearbeiten, anpinnen und durchsuchen.
