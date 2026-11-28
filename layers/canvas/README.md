# Modul `canvas` – Business Model Canvas

**Status:** aktiv seit Session 2.

Das Geschäftsmodell eines Gründungsteams auf einer Seite: neun Felder mit Notizzetteln. Mehrere
Personen des Teams arbeiten gleichzeitig daran, Versionen halten Zwischenstände fest, das
Beratungsteam liest mit und kommentiert einzelne Felder.

## Umfang

- **Canvas je Team** (`/canvas/<teamId>`): klassisches Raster ab 56 rem Breite, darunter eine Spalte in
  Lesereihenfolge. Notizen hinzufügen (Eingabetaste speichert), bearbeiten, löschen, per Maus in ein
  anderes Feld ziehen – **ohne Ziehen** über „Notiz bearbeiten“ mit Auswahl von Feld und Position
  (WCAG 2.5.7). Höchstens 500 Zeichen je Notiz, 40 Notizen je Feld.
- **Übersicht** (`/canvas`): für das Beratungsteam alle Teams mit ausgefüllten Feldern, Notizen und
  offenen Kommentaren; Gründer:innen mit einem Team landen direkt auf ihrem Canvas. Reiter
  „Business Model Canvas“ auf der Teamseite.
- **Versionen** (`/canvas/<teamId>/versionen`): benannte Schnappschüsse, Vergleich zweier Fassungen
  (neu, entfernt, geändert, verschoben – unterschieden durch Linienart und Text, nicht nur Farbe),
  Wiederherstellen mit automatischer Sicherung des vorherigen Stands.
- **Kommentare** je Feld: das Beratungsteam schreibt und löscht, beide Seiten markieren als erledigt.
- **Echtzeit** (ADR 0007): Yjs über einen eigenen WebSocket, Anwesenheit („Ebenfalls geöffnet von …“),
  Verbindungsstatus als Live-Region, Hinweise bei neuen Kommentaren und Wiederherstellungen. Ohne
  Verbindung werden Änderungen einzeln über HTTP gespeichert.

## Aufbau

| Datei                                   | Aufgabe                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `shared/fields.ts`                      | Vorlagen, Felder in Lesereihenfolge, Grenzwerte                          |
| `shared/doc.ts`                         | Yjs-Dokument: Operationen (add/update/move/remove), Prüfung, Lesen       |
| `shared/compare.ts`                     | Vergleich zweier Fassungen                                               |
| `shared/protocol.ts`                    | Nachrichtenformat und Close-Codes des WebSockets                         |
| `shared/sync-client.ts`                 | Browser-Seite der Synchronisation (Socket austauschbar, testbar)         |
| `server/services/boards.ts`             | Laden, Anlegen, Operationen über HTTP, `lockDoc`/`saveDoc`               |
| `server/services/rooms.ts`              | Räume: Abgleich, Prüfung jedes Updates, Anwesenheit, verzögertes Sichern |
| `server/services/room-store.ts`         | Laden und Speichern eines Raums in eigener Transaktion                   |
| `server/services/live.ts`               | Brücke zwischen HTTP-Änderungen und offenen Räumen                       |
| `server/api/canvas/boards/[id]/live.ts` | WebSocket-Endpunkt mit Rechteprüfung beim Verbinden                      |
| `app/composables/useCanvasBoard.ts`     | Live-Dokument im Browser, HTTP als Rückfallebene                         |

## Rechte

| Aktion                   | Bedeutung                                                           | Regel                      |
| ------------------------ | ------------------------------------------------------------------- | -------------------------- |
| `canvas.board.read`      | Canvas eines Teams und seine Versionen ansehen                      | `rules.advisorsAndOwnTeam` |
| `canvas.board.edit`      | Canvas anlegen und bearbeiten, Versionen speichern/wiederherstellen | `rules.ownTeamOnly`        |
| `canvas.comment.read`    | Kommentare lesen                                                    | `rules.advisorsAndOwnTeam` |
| `canvas.comment.manage`  | Kommentieren und Kommentare löschen                                 | `rules.advisorsOnly`       |
| `canvas.comment.resolve` | Kommentare als erledigt markieren oder wieder öffnen                | `rules.advisorsAndOwnTeam` |

Der WebSocket prüft beim Verbinden `canvas.board.read` und merkt sich `canvas.board.edit`; lesende
Verbindungen können keine Änderungen senden. Alle 60 Sekunden wird jede Verbindung erneut geprüft.

**KI-Datenklasse:** `team_internal`. Eine Kontextquelle für den Assistenten gibt es noch nicht
(Backlog F6) – sie braucht einen eigenen Opt-in-Bereich des Teams.

## Datenmodell

```mermaid
erDiagram
  TEAM ||--o{ CANVAS_BOARD : hat
  CANVAS_BOARD ||--o{ CANVAS_VERSION : Versionen
  CANVAS_BOARD ||--o{ CANVAS_COMMENT : Kommentare
  CANVAS_BOARD { enum kind bytea state jsonb content int note_count int revision }
  CANVAS_VERSION { text name enum source jsonb snapshot int note_count }
  CANVAS_COMMENT { text field text body timestamptz resolved_at }
```

`state` (Yjs) ist die Quelle der Wahrheit, `content` die daraus abgeleitete JSON-Ansicht. Ein Canvas je
Team und Vorlage (`unique (team_id, kind)`); bisher nur `business_model`.

## Betrieb

- Der Reverse Proxy muss WebSockets durchreichen. Räume leben im Speicher einer App-Instanz; mehrere
  Instanzen brauchen einen gemeinsamen Kanal (Backlog M8).
- Lizenzhinweis der Vorlage: Business Model Canvas von Strategyzer AG, CC BY-SA 3.0 (auf der Seite
  angegeben).

## Offene Punkte

- F5 Lean Canvas und Value Proposition Canvas, F6 Assistent, F7 Hinweis auf neue Kommentare, F8 Druck/PDF.
- M9 Nachrichten-Limit je Verbindung.
