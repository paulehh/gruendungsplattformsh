# Modul `ip` – Gewerbliche Schutzrechte

**Status:** in Vorbereitung, eingeplant für Session 3 (siehe `BACKLOG.md`).

Patente, Gebrauchsmuster, Marken und Designs eines Gründungsvorhabens – mit Status, Fristen, Kosten und Dokumenten.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/schutzrechte`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Schutzrechte je Team erfassen: Art, Titel, Anmelder:in, Aktenzeichen, Status
- Fristen (Prioritätsjahr, Prüfungsantrag, Jahresgebühren) mit Erinnerung und Eintrag im Kalender
- Kosten je Schutzrecht und Dokumentenablage
- Notizen zur Handlungsfreiheit (Freedom to operate)
- Verknüpfung mit der Reifegrad-Dimension „Schutzrechte“

## Rechte (bereits registriert)

| Aktion            | Bedeutung                                   | Regel                      |
| ----------------- | ------------------------------------------- | -------------------------- |
| `ip.right.read`   | Schutzrechte eines Teams ansehen            | `rules.advisorsAndOwnTeam` |
| `ip.right.manage` | Schutzrechte, Fristen und Dokumente pflegen | `rules.advisorsAndOwnTeam` |

**KI-Datenklasse:** `ip_confidential` – Kontextquelle für den Assistenten erst mit Team-Opt-in registrieren.

## Datenmodell-Entwurf

```mermaid
erDiagram
  TEAM ||--o{ IP_RIGHT : hat
  IP_RIGHT ||--o{ IP_DEADLINE : "Fristen"
  IP_RIGHT ||--o{ IP_DOCUMENT : "Dokumente"
  IP_RIGHT { enum kind enum status text applicant text application_number date filing_date numeric costs_total text fto_notes }
  IP_DEADLINE { text title date due_date boolean done }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Fristen als eigene Tabelle oder als Termine im CRM-Kalender (Entscheidung in Session 3)?
- Rollen innerhalb des Teams: Wer darf vertrauliche FTO-Notizen sehen?
- Anbindung an Patentregister (DPMAregister, Espacenet) als spätere Ausbaustufe.
