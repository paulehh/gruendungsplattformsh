# ADR 0007: Echtzeit-Kollaboration mit Yjs (geplant)

- **Status:** vorgeschlagen – Umsetzung in Session 2
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Am Business Model Canvas sollen mehrere Personen gleichzeitig arbeiten; Versionen sollen
Zwischenstände festhalten. In Session 1 wurde nichts davon gebaut – diese ADR hält die Richtung fest.

## Entscheidung

- **Yjs** als CRDT, Synchronisation über einen **selbst gehosteten WebSocket-Endpunkt** in Nitro
  (crossws). Kein externer Dienst.
- Persistenz des Dokumentzustands in **PostgreSQL** (`bytea`), Versionen als benannte Schnappschüsse.
- Reihenfolge: zuerst Canvas mit Versionen ohne Echtzeit, dann Echtzeit darauf.
- Rechteprüfung beim Verbindungsaufbau mit dem normalen Request-Kontext; der Raum ist an Organisation
  und Team gebunden.

## Alternativen

- Sperren oder „letzte Änderung gewinnt“: einfacher, aber Datenverlust bei gleichzeitiger Arbeit.
- Gehostete Dienste (Liveblocks u. ä.): scheiden wegen der Datenhaltung aus.

## Konsequenzen

- WebSockets müssen vom Reverse Proxy durchgereicht werden.
- Mehrere App-Instanzen brauchen später einen gemeinsamen Kanal (z. B. PostgreSQL LISTEN/NOTIFY).
- Der Entwurf des Datenmodells liegt in `layers/canvas/server/db/schema.draft.ts`.
