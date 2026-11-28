# Modul `canvas` – Business Model Canvas

**Status:** in Vorbereitung, eingeplant für Session 2 (siehe `BACKLOG.md`).

Das Geschäftsmodell gemeinsam entwickeln: mehrere Personen arbeiten gleichzeitig am Canvas, Versionen halten Zwischenstände fest.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/canvas`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Business Model Canvas je Team mit neun Feldern und Notizzetteln
- Versionen: benannte Zwischenstände speichern, vergleichen und wiederherstellen
- Gleichzeitiges Arbeiten in Echtzeit (Yjs) – auch per Tastatur bedienbar
- Kommentare des Beratungsteams je Feld
- Weitere Vorlagen: Lean Canvas und Value Proposition Canvas

## Rechte (bereits registriert)

| Aktion                  | Bedeutung                                                 | Regel                      |
| ----------------------- | --------------------------------------------------------- | -------------------------- |
| `canvas.board.read`     | Canvas eines Teams ansehen                                | `rules.advisorsAndOwnTeam` |
| `canvas.board.edit`     | Canvas des eigenen Teams bearbeiten und Versionen anlegen | `rules.ownTeamOnly`        |
| `canvas.comment.manage` | Canvas kommentieren                                       | `rules.advisorsOnly`       |

**KI-Datenklasse:** `team_internal` – Kontextquelle für den Assistenten erst mit Team-Opt-in registrieren.

## Datenmodell-Entwurf

```mermaid
erDiagram
  TEAM ||--o{ CANVAS_BOARD : hat
  CANVAS_BOARD ||--o{ CANVAS_VERSION : "Versionen"
  CANVAS_BOARD ||--o{ CANVAS_COMMENT : "Kommentare"
  CANVAS_BOARD { enum kind text title jsonb content }
  CANVAS_VERSION { text name jsonb snapshot }
  CANVAS_COMMENT { text field text body timestamptz resolved_at }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Persistenz des Yjs-Dokuments: `bytea`-Spalte mit Updates oder zusammengeführtem Zustand (siehe ADR 0007).
- Rechteprüfung im WebSocket-Handshake und beim Wiederverbinden.
- Tastaturbedienung für das Verschieben von Notizzetteln zwischen Feldern.
