# ADR 0012: Hintergrundjobs mit pg-boss (noch nicht verdrahtet)

- **Status:** akzeptiert – Umsetzung in Session 4
- **Datum:** 2026-11-28 (Session 1)

## Kontext

KI-Reports, News-Abruf, Backups, Importe und E-Mails sollen im Hintergrund laufen, ohne Redis.
In Session 1 gab es keinen Anwendungsfall, der zwingend einen Job braucht.

## Entscheidung

- **pg-boss** (Warteschlange in PostgreSQL) bleibt die Wahl und ist als Abhängigkeit installiert.
- In Session 1 läuft alles **synchron**: E-Mails werden direkt versendet, KI-Vorschläge im Request
  erzeugt (zwischen zwei kurzen Transaktionen, nie innerhalb einer).
- Bei der Einführung zu lösen: pg-boss legt sein Schema selbst an und braucht dafür DDL-Rechte. Das
  Schema wird im Migrationsskript mit der Eigentümer-Rolle angelegt; die Laufzeit-Rolle erhält nur
  die nötigen Rechte. Jobs tragen Organisation und auslösende Person und öffnen ihren eigenen
  Mandantenkontext.

## Alternativen

- Redis-basierte Warteschlangen: zusätzlicher Dienst.
- Zeitgesteuerte Aufgaben über Nitro: genügt nicht für Wiederholungen und Fehlerbehandlung.

## Konsequenzen

- Eine ungenutzte Abhängigkeit bis Session 4 (Schuld T3).
- Der wöchentliche Digest und die News-Recherche hängen daran (H8, H9).
