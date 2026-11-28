# Session 3 – Schutzrechte mit Fristen im Kalender

- **Datum:** 2026-11-28
- **Ziel:** Epic E (gewerbliche Schutzrechte, E1–E4) mit Fristen im Kalender und Erinnerungen, dazu
  B6 (Kalender-Abo per iCal). Voraussetzung dafür: Hintergrundjobs (T3) und zwei kleine
  Kern-Erweiterungen aus T8.

## Erledigt

- **T8 (größtenteils):** `recordAudit` und `definePublicHandler` (öffentliche Endpunkte mit
  Rate-Limit) liegen jetzt im Kern statt im Layer `admin`; `UiInput` kann `readonly`, `inputmode`,
  `step`; `UiCheckbox` hat `srSuffix`; `useFormat` kennt `currency` und `fileSize`.
- **T3 – Hintergrundjobs** (ADR 0012 umgesetzt): pg-boss im Schema `pgboss`, installiert von
  `pnpm db:migrate` mit der Owner-Rolle; die Laufzeitrolle hat nur DML-Rechte. `registerJob()` im Kern,
  Zeitpläne in Europe/Berlin, `JOBS_ENABLED`. `app_organization_ids()` (SECURITY DEFINER) liefert für
  Jobs über alle Organisationen nur die IDs; alles Weitere läuft unter RLS.
- **Kalendertage im Kern:** `layers/core/shared/time.ts` (`todayKey`, `addDays`, `daysBetween`,
  `addMonthsToDay` mit Monatsende-Kappung); das CRM nutzt sie mit.
- **E1 – Schutzrechte erfassen:** Patent, Gebrauchsmuster, Marke, Design mit Status, Anmelder:in, Amt,
  Aktenzeichen, vier Daten, Kosten und Notizen; Übersicht für das Beratungsteam mit Filtern, Seite je
  Team, Detailseite, Löschen mit Bestätigung, Team-Reiter, Start-Widget.
- **E2 – Fristen und Erinnerungen:** Fristen mit Erinnerungsstufen (60/30/14/7/1/0 Tage vorher),
  erledigt markieren, typische Fristen aus Anmelde- bzw. Prioritätstag zum Übernehmen
  (Prioritätsjahr, PCT, Prüfungsantrag, Verlängerung). Täglicher Job `ip.deadline-reminders` (7:00):
  eine Mail je Team an die aktiven Mitglieder und die zuständige Beratung, jede Stufe genau einmal.
- **E3 – Dokumente und FTO-Notizen:** Upload bis 20 MB (Typ am Inhalt geprüft, HTML/SVG abgelehnt),
  Download immer als Anhang; Notizen zur Handlungsfreiheit; Hinweis „vertraulich“.
- **E4 – Schutzrechtsstand im Reifegrad:** Hinweis neben der Dimension `ip` im Vergleich (Anzahl,
  aktive Schutzrechte, nächste Frist, Link) über den neuen Erweiterungspunkt
  `registerDimensionHintSource` (readiness).
- **Kalender:** Erweiterungspunkt `registerCalendarSource` (crm); Schutzrechtsfristen erscheinen als
  ganztägige Einträge in der Monatsansicht und in einer eigenen Liste.
- **B6 – Kalender-Abo:** persönlicher Link je Person und Organisation, nur der Hash gespeichert, einmal
  angezeigt, erneuern und löschen (protokolliert); Feed mit den Rechten der Person (ADR 0014).
- **KI-Assistent:** neuer Freigabebereich „Schutzrechte“ (`ip`), Kontextquelle mit Datenklasse
  `ip_confidential`.
- **Tests:** Unit (Fristlogik, typische Fristen, Dateityp, iCal-Schreiber, Kalendertage), Integration
  (IP, Erinnerungsjob, Kalender-Abo, Jobs mit der Laufzeitrolle), Browser (`e2e/tests/ip.spec.ts`).
- **Doku:** ADR 0012 aktualisiert, ADR 0013 (Erweiterungspunkte) und 0014 (Kalender-Abo) neu,
  READMEs von `ip`, `crm`, `readiness`, `core`, `assistant`, `docs/domain.md`, `AGENTS.md`,
  Rechte-Matrix.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 180 Unit-Tests (Session 2: 154); i18n-Prüfung: 1454 Schlüssel, 1478 Verwendungen                                                                                                                                                                                                          |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 164 Tests (Session 2: 130) – neu u. a. RLS der IP-Tabellen, 404/403 je Rolle, Erinnerungen werden beim Verschieben zurückgesetzt, Dokument-Limit, Erinnerungsjob (einmal je Stufe, Freigabe und Wiederholung nach Mailfehlern, deaktivierte Mitgliedschaft), Token-Lookup-Policy, pg-boss |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 24 Tests (Session 2: 21) – neu: Schutzrecht erfassen bis Download, Übersicht mit Filtern, Team-Reiter und Reifegrad-Hinweis, Frist im Kalender und Abruf des iCal-Feeds ohne Sitzung (danach gelöscht → 404); 40 axe-Prüfungen; keine Anfragen an fremde Ursprünge                        |
| Browser, von Hand                                           | Als Lena (SolarSense) und Jonas (Beratung): Übersicht, Detailseite, Kalender und Startseite angesehen, axe ohne Befund. Gründer:innen mit einem Team werden direkt zu ihrem Team geleitet. Job-Start im Dev-Server-Log (`jobs.started`, 1 Job).                                                 |

## Entscheidungen

- **Fristen als eigene Tabelle im Modul `ip`** statt als Termine im CRM (offene Frage aus Session 1):
  Fristen haben eigene Regeln (Erinnerungsstufen, erledigt, abgeschlossene Schutzrechte). Der Kalender
  zeigt sie über einen Erweiterungspunkt (ADR 0013).
- **Erweiterungspunkte gehören dem anzeigenden Modul** (crm, readiness, assistant); das Modul mit den
  Daten meldet sich an. Dadurch neue erlaubte Richtungen `crm/readiness/assistant ← ip`.
- **Erinnerung beanspruchen, dann senden:** Ein eindeutiger Schlüssel je Frist und Stufe verhindert
  Doppelversand auch bei mehreren Instanzen; schlägt jede Mail fehl, wird der Anspruch freigegeben und
  der Job wiederholt. Spät eingetragene Fristen bekommen nur die dringendste erreichte Stufe.
- **Mails ohne Bezeichnung des Schutzrechts:** Der Titel einer noch nicht angemeldeten Erfindung soll
  nicht in Postfächern und Mailservern landen; die Mail nennt Frist, Art und Team und verlinkt.
- **Kalender-Abo per geheimem Link** statt Basic Auth oder CalDAV (ADR 0014); Lookup über eine eigene
  RLS-Policy statt einer Rolle mit RLS-Bypass.
- **Server-Texte aus der `de.json` des Layers** (Mail, iCal) mit `fill()` – ein erster Schritt zu T9.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **`aria-label` begann nicht mit dem sichtbaren Text** (SC 2.5.3) bei „Bearbeiten“, „Löschen“,
  „Herunterladen“ und „Übernehmen“ – Texte umgestellt („Bearbeiten: Frist …“).
- **Kontrollkästchen „Erledigt“ je Zeile:** ein `aria-label` landete auf dem umgebenden `div` statt am
  Feld. Neu: `UiCheckbox` mit `srSuffix` (versteckt im Label, „Erledigt: <Titel>“).
- **Lange fette Hinweise** (Vertraulichkeit, Abo-Link) waren schwer lesbar – jetzt kurzer Titel plus
  Fließtext.
- **iCal-Maskierung:** Ein beim Schreiben halbierter Backslash hätte Semikolons unmaskiert gelassen;
  der Unit-Test fing es ab. Lehre für die Arbeitsweise: Code mit Backslashes nicht über Shell-Heredocs
  schreiben.
- **Log mit E-Mail-Adresse:** `mail.skipped` protokollierte den Empfänger – entfernt.
- Testseitig: CRM ist nicht abschaltbar (Test nutzt ein abschaltbares Modul), Beträge im
  `type="number"`-Feld mit Punkt, FTO-Notizen sind für die Beratung ein Eingabefeld (`toHaveValue`).

## Offen / bekannte Lücken

- **Virenprüfung** hochgeladener Dateien fehlt (M10); bis dahin nur Typprüfung am Inhalt.
- **Erinnerungen abbestellen** ist nicht möglich (E6, offene Frage O12); Jahresgebühren fehlen (E5).
- **Typische Fristen fachlich gegenlesen lassen** (O10) – sie sind als Orientierung gekennzeichnet.
- **Kalender-Abo und Online-Kalender** (O11): Hinweis in der Oberfläche, Entscheidung bei der
  Organisation.
- **Job-Läufe** nur im Log sichtbar (M11); Dateien bei künftiger Kaskaden-Löschung (T14).
- Mailversand nur mit Mailpit bzw. Test-Sender geprüft, nicht mit einem echten Mailserver.
- Weiterhin offen: **O1** (Lizenz/Marke des Reifegrad-Modells) und **O3** (zulässige KI-Anbieter, AV-Verträge).

## Arbeitsweise in dieser Session

Durchgehend nacheinander, ohne parallele Agents. Erst die Infrastruktur (Jobs, Kalendertage, Kern-
Helfer), dann das Modul, dann die Erweiterungspunkte; jede Stufe mit eigenem Commit. Die
Integrationstests liefen erst nach der Oberfläche – sie fanden keine Fehler in der Fachlogik, haben
aber eine kleine Umstellung erzwungen (Quellen der Erweiterungspunkte als Service statt im Plugin,
damit Tests sie registrieren können).

## Nächster Schritt (Empfehlung für Session 4)

1. O1, O3 und die neuen Fragen O10–O12 entscheiden lassen.
2. **KI-Ausbau** wie geplant (H6–H10, D5, T5) – Digest und News bauen auf den Jobs auf.
3. Klein und nah dran, falls Zeit bleibt: E6 (Erinnerungen abbestellen), F6 (Canvas im Assistenten),
   M10 (Virenprüfung, betrifft alle Uploads).
