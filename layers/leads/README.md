# Modul `leads` – Kontakte und Leads

**Status:** in Vorbereitung, eingeplant für Session 5 (siehe `BACKLOG.md`).

Das kleine CRM für Gründungsteams: potenzielle Kund:innen, Partner und Investor:innen mit Status und nächstem Schritt.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/kontakte`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Kontakte mit Organisation, Rolle und Art (Kund:in, Partner, Investor:in)
- Eigene Pipeline je Team als Liste und Kanban
- Aktivitäten und nächster Schritt je Kontakt
- Einsicht für das Beratungsteam, Bearbeitung nur durch das Team
- Verknüpfung mit der Reifegrad-Dimension „Kund:innen und Markt“

## Rechte (bereits registriert)

| Aktion                 | Bedeutung                                 | Regel                      |
| ---------------------- | ----------------------------------------- | -------------------------- |
| `leads.contact.read`   | Kontakte und Pipeline eines Teams ansehen | `rules.advisorsAndOwnTeam` |
| `leads.contact.manage` | Kontakte des eigenen Teams pflegen        | `rules.ownTeamOnly`        |

**KI-Datenklasse:** `personal` – Kontextquelle für den Assistenten erst mit Team-Opt-in registrieren.

## Datenmodell-Entwurf

```mermaid
erDiagram
  TEAM ||--o{ LEADS_STAGE : "Pipeline"
  TEAM ||--o{ LEADS_CONTACT : hat
  LEADS_STAGE ||--o{ LEADS_CONTACT : "Status"
  LEADS_CONTACT ||--o{ LEADS_ACTIVITY : "Aktivitäten"
  LEADS_CONTACT { text name text company text email enum kind timestamptz next_step_at }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Löschfristen für Kontaktdaten Dritter (DSGVO) und Auskunftsexport.
- Gemeinsame Kanban-Komponente mit dem Berater-CRM in den UI-Layer ziehen.
