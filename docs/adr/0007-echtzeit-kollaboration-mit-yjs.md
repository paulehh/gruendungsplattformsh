# ADR 0007: Echtzeit-Kollaboration mit Yjs

- **Status:** angenommen – umgesetzt in Session 2
- **Datum:** 2026-11-28 (vorgeschlagen in Session 1, umgesetzt in Session 2)

## Kontext

Am Business Model Canvas arbeiten mehrere Personen eines Teams gleichzeitig; das Beratungsteam liest
mit und kommentiert. Versionen halten Zwischenstände fest. Daten dürfen die eigene Infrastruktur nicht
verlassen, die CSP erlaubt nur Verbindungen zum eigenen Ursprung.

## Entscheidung

- **Yjs** als CRDT, Synchronisation über einen **eigenen WebSocket-Endpunkt** in Nitro (crossws,
  `nitro.experimental.websocket` im Layer `canvas`): `GET /api/canvas/boards/<id>/live`. Protokoll:
  y-protocols/sync plus zwei eigene Nachrichtentypen (Anwesenheit, Hinweise), siehe
  `layers/canvas/shared/protocol.ts`. Kein externer Dienst, keine Awareness-Daten vom Client.
- **Ein Dokument ist die Quelle der Wahrheit:** `canvas_board.state` (`bytea`, zusammengeführter
  Yjs-Zustand). `content` (JSON) wird bei jedem Speichern daraus abgeleitet und für Listen,
  Versionen, Vergleich und Server-Rendering genutzt. Notizen liegen in einer Y.Map mit Feld,
  Bruch-Index als Position und Text – so überleben gleichzeitiges Verschieben und Bearbeiten derselben
  Notiz, und doppeltes Verschieben kann keine Kopie erzeugen.
- **Erst Canvas mit Versionen über HTTP, dann Echtzeit darauf** – der HTTP-Weg
  (`POST …/operations`) bleibt als Rückfallebene ohne WebSocket und für Tests erhalten.
- **Rechte beim Verbinden:** Der Handshake trägt das Sitzungs-Cookie; der Handler löst den Kontext
  über `resolveContextFromHeaders` (Kern) auf, prüft Modul-Schalter und `canvas.board.read` am Board
  (unter RLS) und merkt sich `canvas.board.edit`. Fremde `Origin` werden mit 403 abgewiesen
  (Cross-Site-WebSocket-Hijacking). Andere Ablehnungen kommen als Close-Code nach dem Upgrade
  (4401/4403/4404), weil Browser den HTTP-Status eines gescheiterten Handshakes nicht sehen – der
  Client verbindet sich dann nicht erneut. Alle 60 Sekunden prüft der Server jede Verbindung erneut.
- **Jedes Update wird geprüft:** Der Server wendet es zuerst auf eine Kopie an und prüft das Ergebnis
  (`validateDoc`: nur `notes`, gültige Felder, Textlänge). Lesende Verbindungen dürfen gar nicht
  schreiben. Abgelehnte Updates werden mit einem Hinweis beantwortet; der Browser lädt das Board dann
  neu, weil spätere Updates auf dem abgelehnten aufbauen würden. Die Grenze von 40 Notizen je Feld
  gilt lokal streng, beim Zusammenführen mit einer Toleranz (gleichzeitiges Hinzufügen).
- **Speichern:** verzögert (1 s, spätestens nach 5 s) und beim Verlassen der letzten Person, in eigener
  kurzer Transaktion mit Org-Kontext; zusammengeführt mit dem gespeicherten Zustand, nie überschrieben.
  Änderungen über HTTP (Operationen, Wiederherstellung) führen den Live-Zustand vor dem Speichern
  zusammen und geben ihr Ergebnis nach dem Commit an den Raum weiter (`liveDocs`).
- **Ohne Verbindung:** Der Browser zeigt den Verbindungsstatus (Text und Symbol, Live-Region) und
  speichert Änderungen einzeln über HTTP; nach dem Wiederverbinden gleicht Yjs den Rest ab.

## Alternativen

- Sperren oder „letzte Änderung gewinnt“: einfacher, aber Datenverlust bei gleichzeitiger Arbeit.
- Gehostete Dienste (Liveblocks u. ä.) oder y-websocket-Server als eigener Prozess: zusätzlicher Dienst
  bzw. Datenhaltung außerhalb; die Rechteprüfung müsste dupliziert werden.
- Notizen als Y.Array je Feld: Verschieben wäre Löschen und Einfügen – gleichzeitiges Verschieben
  erzeugt dann Kopien.

## Konsequenzen

- Der Reverse Proxy muss WebSockets durchreichen (`Upgrade`-Header). Die CSP bleibt bei
  `connect-src 'self'`; Browser werten das auch für `ws:`/`wss:` desselben Hosts.
- Räume leben im Speicher **einer** App-Instanz. Für mehrere Instanzen braucht es einen gemeinsamen
  Kanal (z. B. PostgreSQL LISTEN/NOTIFY) oder Sticky Sessions je Board – im Backlog (M8).
- Das Sitzungs-Cookie wird für die Dauer der Verbindung im Speicher gehalten (für die erneute Prüfung),
  nie geloggt.
