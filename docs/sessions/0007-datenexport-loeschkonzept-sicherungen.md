# Session 7 – Datenexport, Datenauskunft, Löschkonzept, Sicherungen

- **Datum:** 2026-11-29
- **Ziel:** Epic J (Import/Export, Layer `transfer`), Epic K (Sicherungen, Layer `backup`) und M3
  (Löschkonzept): Datenauskunft (J3), Datenpaket je Team (J4), Listenexporte im CRM (J1),
  Aufbewahrungsfristen mit Löschwegen (M3, T14), automatische Sicherungen (K2) mit Übersicht (K3).
  Import (J2) nur, falls Zeit bleibt – sie blieb nicht.

## Erledigt

- **Vorarbeit:** ZIP-, XLSX- und CSV-Schreiber aus `finance` in den Kern verschoben, dazu
  `sendDownload` (Attachment, `nosniff`, `no-store`, ASCII-Dateiname) und `fileSlug`; XLSX kennt
  Datums- und Zeitzellen.
- **J3 – Datenauskunft** (`/admin/datenauskunft`): neuer Erweiterungspunkt `registerExportSource`
  im Modul `transfer`; alle elf Module mit Daten melden eine Quelle an. Admins wählen eine Person
  (auch deaktivierte), sehen vorab Bereiche und Anzahl und laden ein ZIP mit `LIESMICH.txt` (Angaben
  nach Art. 15 Abs. 1), `daten.xlsx`, `daten.json`, einer CSV je Bereich und der
  Datenschutzerklärung. Auch abgeschaltete Module, auch interne Notizen zu den Teams der Person (mit
  Prüfhinweis nach Art. 15 Abs. 4), nie Passwort- oder Token-Hashes. Ein Unit-Test liest alle
  Schemas und verlangt, dass jede Spalte mit Fremdschlüssel auf `user` von einer Quelle offengelegt
  wird.
- **J4 – Datenpaket je Team** (`/datenexport`): Gründer:innen ihr Team, das Beratungsteam jedes
  Team; jede Quelle prüft ihre Rechte, interne Notizen bleiben für Gründer:innen draußen,
  abgeschaltete Module fehlen; die Finanzplanung liegt als Arbeitsmappe bei.
- **J1 – Listenexporte im CRM:** Teamtabelle (alle Treffer von Suche und Filtern in der gewählten
  Sortierung), Termine des Kalendermonats und Gesprächsanfragen des gewählten Filters als XLSX, CSV
  oder JSON über `UiExportDialog`; `exportList` in `transfer` schreibt die Datei und protokolliert
  Liste, Format, Filter und Anzahl (ohne Suchbegriff). Obergrenze 10.000 Zeilen statt
  Hintergrundjob – eine solche Datei entsteht in unter 100 ms (gemessen).
- **M3 – Löschkonzept:** Zweck und Löschweg aller 55 Tabellen in `module.ts` (`retention`), daraus
  `docs/retention.md` (`pnpm docs:retention`); Unit-Test gegen fehlende, falsch zugeordnete oder
  ungültige Regeln. Täglicher Job `core.retention.purge` für Sitzungen und Tokens (30 Tage nach
  Ablauf), Einladungen (90 Tage), KI-Gespräche (1 Jahr nach der letzten Nachricht), KI-Protokoll
  (2 Jahre), Protokoll (3 Jahre), Versandschutz des Wochenüberblicks und Sicherungsläufe (1 Jahr).
- **Teams löschen (M3, T14):** Admins löschen archivierte Teams auf der Teamseite nach Eingabe des
  Namens; eine Anweisung löscht über die Kaskaden alle Daten aller Module, Dateien nennt
  `registerTeamFileSource` (heute: Dokumente der Schutzrechte), sie werden nach dem Commit entfernt.
- **K2 – Sicherungen:** `pnpm backup` verschlüsselt mit gpg (AES-256, Passphrase-Datei, auf Wunsch
  Pflicht), löscht Sicherungen nach `BACKUP_KEEP_DAYS` und schreibt jeden Lauf in `backup_run`;
  `pnpm restore` entschlüsselt. Den Zeitplan richtet der Betrieb ein (systemd-Timer oder cron,
  `docs/betrieb.md`).
- **K3 – Übersicht** (`/admin/backup`, teilweise): Stand (aktuell, älter als 26 Stunden,
  fehlgeschlagen, hängengebliebener Lauf) und die letzten 30 Läufe mit Dauer, Größen und
  Verschlüsselung.
- **Gründe von Gesprächsanfragen** des Assistenten tragen in Exporten ihren Namen
  (`registerConsultationReasons` im CRM).
- **Doku:** ADR 0021 und 0022, `docs/betrieb.md`, `docs/retention.md` (neu), `docs/domain.md`
  (Glossar, Regeln 26–28), `docs/permissions.md`, READMEs von `transfer` und `backup`, `AGENTS.md`
  (Datenexport, Löschkonzept, Abhängigkeiten, Checkliste), `BACKLOG.md`, `CHANGELOG.md`.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                                          |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 323 Unit-Tests (Session 6: 287) – neu: Paketformat, Zellen, Blattnamen, Vollständigkeit der Auskunft, Listendateien, Obergrenze, Löschregeln, Monatsbereich, Gründe-Registry, Stand der Sicherung; 2646 i18n-Schlüssel      |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 267 Tests (Session 6: 237) – neu: Auskunft nur für Admins und nur in der eigenen Organisation, private KI-Gespräche, Team-Paket je Rolle, Listenexporte mit Filtern und Protokoll, Löschjob, Löschen von Teams, Sicherungen |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 45 Tests in 3,2 min (Session 6: 37) – neu: Datenpaket, Datenauskunft mit Protokoll, Listenexporte (JSON- und CSV-Inhalt geprüft), Team löschen mit Fehlermeldung, Sicherungen; 7 neue axe-Prüfungen                         |
| Pakete von Hand                                             | Auskunft und Datenpaket aus dem Dev-Server entpackt, Arbeitsmappen mit openpyxl gelesen (Blattnamen, Datums- und Euroformate), CSV und JSON geprüft                                                                               |
| Sicherung von Hand                                          | `pnpm backup` mit Passphrase → zwei `.gpg`-Dateien, Lauf „ok“ in `backup_run`; Wiederherstellung in eine eigene Datenbank (9 Teams, Lauf „ok“); ohne Passphrase klarer Abbruch                                                    |

Durchgeklickt im Browser (Screenshots über Playwright): Admin (Datenauskunft, Protokoll, Team
löschen mit Fehlermeldung, Sicherungen), Berater (Datenexport, drei Export-Dialoge mit Download),
Gründerin (Datenpaket).

## Entscheidungen (ADR 0021, ADR 0022)

- **Registry `registerExportSource` in `transfer`**: Module liefern Tabellen mit typisierten Spalten,
  `transfer` schreibt Pakete und kennt keine fremden Tabellen. `transfer` ist nicht abschaltbar.
- **Auskunft über alle Module, auch abgeschaltete**; Vollständigkeit per Test über alle
  Personen-Fremdschlüssel.
- **Synchron und ohne Speicherung** statt Hintergrundjob mit gespeicherter Datei – keine weitere
  Kopie personenbezogener Daten.
- **Löschregeln in `module.ts`** neben den Rechten, generierte Doku, ein generischer Löschjob.
- **Fristen als Vorschlag** (O9 bleibt offen bis zur Bestätigung durch den Datenschutz).
- **Sicherung außerhalb der Anwendung:** `pg_dump` bräuchte eine Rolle, die RLS umgeht – die bekommt
  die Anwendung nicht. Abweichung von der Backlog-Formulierung „Zeitplan als Hintergrundjob“.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **KI-Gespräche in der Auskunft** widersprachen Regel 7 („privat – auch gegenüber Admins“), weil
  Admins die Auskunft erstellen. Beim Abgleich mit `docs/domain.md` aufgefallen: Die Auskunft nennt
  jetzt nur Anzahl und Zeitpunkte, `LIESMICH.txt` erklärt das; Integrationstest dazu.
- **Gründe des Assistenten** erschienen in Exporten als Code (`explicit_request`), weil sie nur in
  der `de.json` des Assistenten stehen – Registry im CRM. Der Integrationstest fiel erst im
  Gesamtlauf auf, weil andere Testdateien solche Anfragen anlegen.
- **Reihenfolge der Bereiche** hing von der Startreihenfolge der Plugins ab – feste Sortierung.
- **`import.meta.glob`** in einem Unit-Test lief, bestand aber die Typprüfung nicht – Laden über
  `node:fs` (gemeinsamer Helfer `tests/helpers/layers.ts`).
- **Wiederherstellung ohne Passphrase** endete mit einer gzip-Meldung – Prüfung vorab.
- **i18n:** Listen als Objekte mit Nummernschlüsseln (Arrays lehnt die Prüfung ab); BOM und
  geschützte Leerzeichen als Escape schreiben (wie in Session 6).

## Offen / bekannte Lücken

- **J2 Import** von CRM-Daten (Vorschau, Fehlerbericht, Dubletten) – nicht begonnen; O5 (Format der
  bestehenden Plattform) fehlt weiterhin.
- **K3, zweiter Teil:** Export der ganzen Organisation – Zweck erst klären (O16).
- **O9:** Fristen mit der oder dem Datenschutzbeauftragten bestätigen.
- **T18:** News-Meldungen und Termine ohne Team ohne automatische Löschung; Regeltexte im
  Browser-Bundle.
- Das vollständige Entfernen einer Person (I9) und das Löschen einer Organisation (I8) sind als
  Löschwege dokumentiert, aber nicht gebaut.
- Weiterhin offen: B5, B7, C4–C6, G5–G8, H15–H17, T15, T17, O1, O14, O15.

## Arbeitsweise in dieser Session

Nacheinander, ohne parallele Agents; ein Commit je Story (J3/J4, J1, M3, K2/K3) plus Fix und Doku.
Der Kontext wurde einmal zusammengefasst, die Arbeit lief danach ohne Bruch weiter. Neue Browser-Specs
liefen zuerst gegen den Dev-Server, danach im vollständigen Lauf gegen den Produktions-Build.

## Nächster Schritt (Empfehlung für Session 8)

1. Wie geplant **Userverwaltung** (I4–I9) – mit **I9** (Person vollständig entfernen, Historie
   anonymisieren) als Löschweg „Konto“ des Löschkonzepts; Exportquelle und Löschregel für neue
   Tabellen nicht vergessen (Tests erzwingen beides).
2. O9 und O16 mit der Organisation klären; danach J2 (Import) und der Organisations-Export.
