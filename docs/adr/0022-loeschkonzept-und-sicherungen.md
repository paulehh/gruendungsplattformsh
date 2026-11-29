# ADR 0022: Löschkonzept in den Moduldefinitionen, Sicherungen außerhalb der Anwendung

- **Status:** angenommen
- **Datum:** 2026-11-29 (Session 7)
- **Ergänzt:** ADR 0002 (Modularisierung), ADR 0003 (Row-Level-Security), ADR 0012 (Hintergrundjobs)

## Kontext

M3 verlangt für jede Tabelle eine dokumentierte und umgesetzte Frist mit Löschweg; K2/K3 verlangen
automatische, verschlüsselte Sicherungen mit Aufbewahrung und eine Übersicht für Admins. Die Plattform
hat 55 Tabellen in elf Modulen. Die Fristen selbst sind eine fachliche Frage, die noch nicht
beantwortet ist (O9).

## Entscheidung

- **Regeln in `module.ts` (`retention`)**, je Tabelle: Zweck, Löschweg (`team`, `account`, `parent`,
  `organization` – jeweils per Fremdschlüssel mit Kaskade – oder `age` mit Tagen und Datumsspalte).
  Die Regeln stehen neben den Rechten, weil sie wie diese deklarativ sind und Dokumentation erzeugen:
  `pnpm docs:retention` schreibt `docs/retention.md`. Ein Unit-Test schlägt fehl, wenn eine Tabelle
  keine Regel hat, eine Regel im falschen Modul steht oder auf eine fehlende Spalte zeigt.
- **Ein täglicher Job** `core.retention.purge` (3:30 Uhr, `stately`) setzt alle `age`-Regeln um:
  je Organisation in eigener Transaktion mit Mandantenkontext, Tabellen ohne Organisation (Sitzungen,
  Tokens, Sicherungsläufe) einmal. Tabellen- und Spaltennamen kommen nur aus den Moduldefinitionen.
- **Vorgeschlagene Fristen** (O9 bleibt offen, Abstimmung mit der oder dem Datenschutzbeauftragten):
  Sitzungen und Tokens 30 Tage nach Ablauf, Einladungen 90 Tage nach Ablauf, Gespräche mit dem
  KI-Assistenten 1 Jahr nach der letzten Nachricht, KI-Protokoll 2 Jahre, Protokoll 3 Jahre,
  Versandschutz des Wochenüberblicks 1 Jahr, Sicherungsläufe 1 Jahr. Fachdaten der Teams bleiben, bis
  das Team gelöscht wird.
- **Löschen eines Teams** (T14): Admins löschen nur archivierte Teams, nach Eingabe des Teamnamens.
  Eine Anweisung löscht alles (Kaskade über alle Module); Dateien nennt jedes Modul über
  `registerTeamFileSource` im Kern, die Anwendung entfernt sie nach dem Commit aus dem Speicher.
  Das Protokoll vermerkt die Löschung (`core.team.deleted`).
- **Sicherungen laufen außerhalb der Anwendung:** `pnpm backup` als systemd-Timer oder cron-Job des
  Betriebs (`docs/betrieb.md`), verschlüsselt mit gpg (AES-256, Passphrase-Datei), mit Aufbewahrung
  (`BACKUP_KEEP_DAYS`). Das Skript schreibt jeden Lauf in `backup_run` (ohne Organisation, ohne RLS,
  ohne Speicherorte); Admins sehen unter „Sicherungen“ Stand und Verlauf und eine Warnung, wenn die
  letzte erfolgreiche Sicherung älter als 26 Stunden ist oder der letzte Lauf scheiterte.

## Alternativen

- **Fristen in einer eigenen Datei je Modul (`server/retention.ts`):** hielte Doku-Texte aus dem
  Browser-Bundle (rund 5 KB), bräuchte aber eine zweite Registry; `module.ts` ist bereits die Stelle,
  an der ein Modul sich beschreibt.
- **Fristen je Organisation einstellbar:** sinnvoll, sobald O9 entschieden ist; bis dahin wäre es
  Konfiguration ohne fachliche Grundlage.
- **Sicherung als Hintergrundjob in der Anwendung** (Backlog K2): `pg_dump` braucht eine Rolle, die
  Row-Level-Security umgeht, und das Programm `pg_dump` im App-Container. Beides gäbe der
  Anwendung die Möglichkeit, alle Mandanten zu lesen – genau das schließt ADR 0003 aus. Der
  Zeitplan liegt deshalb beim Betrieb; die Anwendung zeigt nur den Stand.
- **Automatisches Löschen archivierter Teams nach einer Frist:** zu riskant ohne fachliche Vorgabe;
  das Löschen bleibt eine bewusste Handlung von Admins.

## Konsequenzen

- Jede neue Tabelle braucht eine Regel in `module.ts` und danach `pnpm docs:retention`.
- Das vollständige Entfernen einer Person (I9) und das Löschen einer Organisation (I8) sind als
  Löschwege dokumentiert, aber noch nicht gebaut.
- Nach einer Wiederherstellung kommen seit der Sicherung gelöschte Daten zurück; `docs/betrieb.md`
  beschreibt das.
- Den Zeitplan der Sicherung muss der Betrieb einrichten; ohne ihn zeigt die Übersicht
  „Noch keine Sicherung“.
