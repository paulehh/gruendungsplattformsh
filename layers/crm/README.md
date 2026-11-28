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
| `crm_appointment`          | Termin, Frist oder Veranstaltung. Ohne Team = interner Termin. `visible_to_team` steuert, ob das Team ihn sieht.                      |
| `crm_consultation_request` | Gesprächsanfrage eines Teams (`source`: `manual` oder `assistant`), immer mit einer Aufgabe fürs Beratungsteam gekoppelt (`task_id`). |

Alle Tabellen haben `organization_id` und eine RLS-Policy (`tenantIsolation`).

```mermaid
erDiagram
  team ||--o{ crm_note : hat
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

Teams anlegen, bearbeiten und verschieben nutzt das Kern-Recht `core.team.manage`.

## API (`/api/crm`)

| Methode und Pfad                                     | Zweck                                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET teams`                                          | Tabelle: `page`, `pageSize`, `sort`, `order`, `q`, `phaseId`, `status` → `{ items, total }` |
| `POST teams`, `PATCH teams/:id`                      | Team anlegen / bearbeiten                                                                   |
| `POST teams/:id/move`                                | Kanban: `{ phaseId, position }`, nummeriert die Zielphase neu                               |
| `GET board`                                          | Phasen mit Teams in Board-Reihenfolge                                                       |
| `GET meta`                                           | Phasen, Hochschulen, Berater:innen für Auswahlfelder                                        |
| `GET/POST teams/:id/notes`, `DELETE notes/:id`       | Interne Notizen                                                                             |
| `GET appointments`                                   | `from`, `to` (Kalendertage, inklusive), `teamId`, `limit`                                   |
| `POST appointments`, `PATCH/DELETE appointments/:id` | Termine verwalten                                                                           |
| `GET consultations`                                  | `status`, `pending=true`, `teamId`                                                          |
| `POST consultations`                                 | Manuelle Gesprächsanfrage                                                                   |
| `PATCH consultations/:id`                            | Status ändern; die gekoppelte Aufgabe folgt                                                 |

## Schnittstelle für andere Module

```ts
// layers/crm/server/services/consultations.ts
createConsultationRequest(db, ctx, { teamId, source: 'assistant' | 'manual', reason, summary })
// → { id, taskId }
```

Der KI-Assistent ruft diese Funktion auf, wenn er eskaliert. Sie prüft `crm.consultation.create` für
das Team und legt zusätzlich eine Aufgabe an (`kind: consultation`, `audience: advisors`,
`sourceType: assistant_escalation` bzw. `manual`), die Gründer:innen nicht sehen.

## Oberfläche

- `/teams` – Tabelle (TanStack Table v9: Spaltenmodell, Sortierung, Spalten ein-/ausblenden; Daten,
  Sortierung und Blättern kommen vom Server) und Kanban. Ansicht steht in der URL (`?ansicht=kanban`).
- Kanban ist auf drei Wegen bedienbar: Ziehen mit der Maus, Auswahlfeld „Phase ändern“ je Karte
  (Alternative ohne Ziehen, WCAG 2.5.7) und Tastatur (Schaltfläche „Verschieben“, Pfeiltasten,
  Eingabe/Leertaste, Escape). Änderungen werden sofort angezeigt und bei Fehlern zurückgerollt.
- `/teams/:id` – Reiter aus der Modul-Registry (`teamTabs`). Dieser Layer liefert Übersicht, Notizen
  und Termine; weitere Module hängen eigene Reiter an. Aktiver Reiter steht in der URL (`?tab=`).
- `/kalender` – eigene Monatsansicht als Tabelle (Montag zuerst) plus Liste; für Gründer:innen nur
  lesend. Monat steht in der URL (`?monat=2026-11`).
- `/anfragen` – Gesprächsanfragen bearbeiten.
- Startseiten-Karten: offene Gesprächsanfragen (Beratungsteam), nächste Termine (alle), „Gespräch
  anfragen“ (Gründer:innen).

Zeitangaben werden unabhängig von Server- und Browser-Zeitzone in `Europe/Berlin` dargestellt und
eingegeben (`shared/calendar.ts`).

## Tests

- `tests/unit/kanban.test.ts`, `tests/unit/calendar.test.ts` – reine Logik.
- `tests/integration/crm.test.ts` – gegen echtes PostgreSQL mit der Laufzeitrolle: RLS der CRM-Tabellen,
  Notizen für Gründer:innen gesperrt, Sichtbarkeit von Terminen, Gesprächsanfrage erzeugt interne
  Aufgabe, Tabelle/Kanban, fremde Organisation → „nicht gefunden“.

## Offene Punkte

- **iCal-Export** der Termine (Feed je Nutzer:in mit Token) und Erinnerungen per E-Mail.
- **Personen/Kontakte** ohne Benutzerkonto (`crm_person`) und Pflege der **Hochschulen** und
  **Betreuungsphasen** in einer Admin-Maske; bisher kommen sie nur aus den Seed-Daten.
- **Gespeicherte Spaltenkonfiguration**: die Auswahl liegt derzeit nur im `localStorage` des Browsers,
  nicht am Konto; gespeicherte Filter/Ansichten fehlen.
- **Termine für alle Teams** (Veranstaltungen): ein Termin gehört bisher zu genau einem Team oder ist
  intern.
- Kalender: Wochen- und Tagesansicht, Verschieben per Ziehen, Serientermine.
- Teammitglieder im CRM zuordnen/entfernen (bisher nur über Einladungen in der Nutzerverwaltung).
- Tabellenspalte „Readiness-Status“ – braucht einen Erweiterungspunkt, damit das CRM nicht vom
  Readiness-Modul abhängt.
- Notizen bearbeiten, anpinnen und durchsuchen.
