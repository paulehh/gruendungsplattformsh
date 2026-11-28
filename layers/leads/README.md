# Modul `leads` – Kontakte und Pipeline der Gründungsteams

**Status:** aktiv seit Session 5 (C1–C3).

Das kleine CRM für Gründungsteams: potenzielle Kund:innen, Partner und Investor:innen mit Phase in
einer eigenen Pipeline, nächstem Schritt und Aktivitäten. Bearbeiten kann nur das Team selbst; das
Beratungsteam liest mit.

## Oberfläche

- `/kontakte` – Gründer:innen mit einem Team landen direkt auf dessen Seite, sonst Auswahl der Teams.
  Der Navigationseintrag gilt nur Gründer:innen; das Beratungsteam kommt über die Teamseite.
- `/kontakte/:teamId` – Reiter **Liste** (Suche, Filter nach Art und Phase, Sortierung, Seiten) und
  **Kanban** (`?ansicht=kanban`). Das Kanban ist `UiKanban` aus dem UI-Layer: Ziehen, Auswahlfeld
  „Phase ändern“ je Karte und Tastatur. Kontakte ohne Phase stehen in der Spalte „Nicht in der
  Pipeline“, die nichts aufnimmt. „Pipeline einrichten“ schlägt sechs Phasen vor
  (`shared/pipeline.ts`); Phasen umbenennen, mit Schaltflächen umsortieren, hinzufügen, entfernen.
- `/kontakte/:teamId/:contactId` – Angaben, nächster Schritt, Notizen, Aktivitäten (erfassen, löschen).
- Reiter **Kontakte** auf der Teamseite (`LeadsTeamTab`): Anzahl nach Art, Kontakte je Phase und die
  nächsten Schritte der kommenden 14 Tage (inkl. überfälliger).
- Für das Beratungsteam ist alles lesend: keine Schaltflächen, kein Verschieben.

## Rechte

| Aktion                 | Bedeutung                                                    | Regel                      |
| ---------------------- | ------------------------------------------------------------ | -------------------------- |
| `leads.contact.read`   | Kontakte, Aktivitäten und Pipeline eines Teams ansehen       | `rules.advisorsAndOwnTeam` |
| `leads.contact.manage` | Kontakte, Aktivitäten und Pipeline des eigenen Teams pflegen | `rules.ownTeamOnly`        |

Fremde Organisation → 404, fremdes Team derselben Organisation → 403. Eine Phase aus der Eingabe wird
unter RLS geladen und muss zum selben Team gehören (`leads_stage_invalid`).

## Datenmodell

```mermaid
erDiagram
  TEAM ||--o{ LEADS_STAGE : "Pipeline"
  TEAM ||--o{ LEADS_CONTACT : hat
  LEADS_STAGE ||--o{ LEADS_CONTACT : "Phase"
  LEADS_CONTACT ||--o{ LEADS_ACTIVITY : "Aktivitäten"
  LEADS_STAGE { text name int position }
  LEADS_CONTACT { text name text company text role text email text phone enum kind int position text next_step date next_step_on text notes }
  LEADS_ACTIVITY { enum kind text body date happened_on }
```

- `leads_contact.stage_id` wird beim Entfernen der Phase `null`; `position` ordnet die Karten einer
  Phase (wie `team.phase_position` im Berater-CRM).
- `leads_activity.team_id` steht redundant am Datensatz, damit die Rechteprüfung ohne Join auskommt.
- Alles hängt am Team (`on delete cascade`): Wird ein Team gelöscht, sind seine Kontakte weg.

## API

| Endpunkt                                     | Zweck                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| `GET /api/leads/teams/:teamId`               | Kopf der Seite und Team-Reiter: Phasen, Zahlen, Fälliges               |
| `GET/POST /api/leads/teams/:teamId/contacts` | Liste (`q`, `kind`, `stage` = id oder `none`, `sort`, `page`), Anlegen |
| `GET /api/leads/teams/:teamId/board`         | Kanban: Phasen mit Karten, Kontakte ohne Phase                         |
| `PUT /api/leads/teams/:teamId/stages`        | Ganze Pipeline speichern (Reihenfolge = Liste)                         |
| `GET/PATCH/DELETE /api/leads/contacts/:id`   | Kontakt mit Aktivitäten                                                |
| `POST /api/leads/contacts/:id/move`          | Kanban: `{ stageId, position }`                                        |
| `POST /api/leads/contacts/:id/activities`    | Aktivität erfassen                                                     |
| `DELETE /api/leads/activities/:id`           | Aktivität löschen                                                      |

## Datenschutz

Kontakte sind personenbezogene Daten Dritter (KI-Datenklasse `personal`). Es gibt **keine**
Kontextquelle für den Assistenten; die Seite erinnert das Team daran, nur das Nötige zu erfassen und
nicht mehr benötigte Kontakte zu löschen. Logs enthalten nur IDs.

## Offene Punkte

- Löschfristen für Kontaktdaten Dritter und Auskunftsexport (DSGVO), z. B. Hinweis auf Kontakte ohne
  Aktivität seit 12 Monaten.
- Nächste Schritte als Kalenderquelle (`registerCalendarSource`) und als Widget auf der Startseite.
- Kontextquelle für den Assistenten nur mit Team-Opt-in und Pseudonymisierung.
- Verknüpfung mit der Reifegrad-Dimension „Kund:innen und Markt“ (Hinweis über
  `registerDimensionHintSource`, z. B. „12 Gespräche mit Kund:innen, 2 Angebote“).
- Import aus CSV/vCard.
