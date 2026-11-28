# ADR 0012: Hintergrundjobs mit pg-boss

- **Status:** angenommen – umgesetzt in Session 3
- **Datum:** 2026-11-28 (beschlossen in Session 1, umgesetzt in Session 3)

## Kontext

KI-Reports, News-Abruf, Backups, Importe und E-Mails sollen im Hintergrund laufen, ohne Redis.
In Session 1 gab es keinen Anwendungsfall, der zwingend einen Job braucht. Mit den Fristen bei
Schutzrechten (Session 3) kam der erste: tägliche Erinnerungen per E-Mail, ohne dass jemand die
Seite öffnet.

## Entscheidung

- **pg-boss** (Warteschlange in PostgreSQL, Version 12) im eigenen Schema `pgboss`.
- **Schema nur per Migration:** `pnpm db:migrate` installiert bzw. aktualisiert das Schema mit der
  Eigentümer-Rolle (`installJobSchema` in `layers/core/server/services/jobs.ts`) und gibt der
  Laufzeitrolle danach nur DML-Rechte (Tabellen, Sequenzen, Funktionen). Zur Laufzeit startet pg-boss
  mit `migrate: false` und `createSchema: false`; Queues ohne Partitionierung brauchen kein DDL.
- **Registrierung im Kern:** Module melden Jobs aus einem Nitro-Plugin mit
  `registerJob({ name, cron?, retryLimit?, handler })` an; das Kern-Plugin startet die Warteschlange
  einmal (abschaltbar über `JOBS_ENABLED`) und hängt alle Jobs an – unabhängig von der Reihenfolge der
  Plugins. Zeitpläne laufen in der Plattform-Zeitzone (Europe/Berlin), verpasste Läufe werden einmal
  nachgeholt. pg-boss sorgt dafür, dass ein Zeitplan auch bei mehreren Instanzen nur einmal auslöst.
- **Jobs tragen nur IDs** (Organisation, Datensatz, auslösende Person) und öffnen ihre eigene
  Mandanten-Transaktion. Für Jobs über alle Organisationen gibt es genau eine Ausnahme von RLS:
  `app_organization_ids()` (`SECURITY DEFINER`, Migration `0002_jobs.sql`) liefert nur die IDs der
  Organisationen; jede weitere Abfrage läuft unter RLS in `withTenant({ organizationId, userId: null })`.
- **Wiederholungen ohne Doppelversand:** Ein Job wirft bei Fehlern, pg-boss wiederholt ihn (Standard:
  2 Wiederholungen, wachsender Abstand). Was nicht doppelt passieren darf, sichert der Job selbst ab –
  die Fristenerinnerung beansprucht jede Erinnerungsstufe über einen eindeutigen Schlüssel, bevor sie
  sendet, und gibt den Anspruch wieder frei, wenn keine Mail zugestellt wurde.

## Alternativen

- Redis-basierte Warteschlangen: zusätzlicher Dienst.
- Zeitgesteuerte Aufgaben über Nitro: genügt nicht für Wiederholungen, Fehlerbehandlung und mehrere
  Instanzen.
- Schema durch pg-boss selbst anlegen lassen: verlangt DDL-Rechte der Laufzeitrolle.
- Eine Rolle mit RLS-Bypass für Jobs: weitreichender als eine Funktion, die nur IDs liefert.

## Konsequenzen

- Erster Job: `ip.deadline-reminders` (täglich 7:00). Digest und News (H8, H9), Backups (K2) und
  Exporte (J1) bauen darauf auf.
- Einladungen und KI-Vorschläge laufen weiterhin synchron; sie können später als Job laufen.
- Fehlgeschlagene Läufe sind bisher nur im Log sichtbar (Backlog M11).
- Integrationstest `layers/core/tests/integration/jobs.test.ts` prüft Queue und Zeitplan mit der
  Laufzeitrolle.
