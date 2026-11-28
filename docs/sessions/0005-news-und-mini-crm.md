# Session 5 – News, Mini-CRM der Teams, Betreuungsphasen

- **Datum:** 2026-11-28/29
- **Ziel:** H9 (News zu Förderprogrammen, aus Session 4), danach das Mini-CRM der Teams (C1–C3) und,
  wenn Zeit bleibt, B5, B7, B8.
- **Entscheidungen zu Beginn** (abgefragt): O4 – Team-Opt-in bindet das Beratungsteam nur bei
  externen Modellen; O13 – Wochenüberblick bleibt, wie er ist; O14 – noch offen.

## Erledigt

- **O4 umgesetzt** (ADR 0018): `waivesConsent(provider, role)` im KI-Tor – lokale Modelle dürfen für
  Admins und Berater:innen auch nicht freigegebene Bereiche nutzen, das Audit-Log vermerkt es
  (`ai_audit_log.consent_waived`), Briefing und Assistent zeigen, welche Bereiche ohne Freigabe genutzt
  wurden. Externe Modelle und Gründer:innen: unverändert.
- **H9 – News und Förderprogramme** (Layer `news`, ADR 0019): Quellen als Feed (RSS 2.0, RSS 1.0,
  Atom) oder Webseite ohne Feed; Abruf nur durch den Server als Job (`news.schedule` dreimal täglich,
  `news.fetch` je Organisation, `stately`), bedingte Anfragen, 90-Tage-Grenze; Fristvorschlag aus dem
  Text (`shared/deadline.ts`); Zusammenfassung über `runAi` im Namen der Person, die die Quelle angelegt
  hat (höchstens zehn je Lauf, Versuch vermerkt). Kuratieren (neu/übernommen/verworfen), Bearbeiten,
  Erfassen von Hand, Weiterleiten an Teams mit Hinweis; Förderhinweise als Widget auf der Startseite,
  unter `/news` und im Reiter der Teamseite; Fristen als Kalenderquelle (auch iCal und Wochenüberblick).
  Abrufer mit SSRF-Schutz: nur `https:`, aufgelöste Adressen beim Verbinden geprüft (`lookup`), auch
  eingebettetes IPv4 in IPv6, jede Weiterleitung neu geprüft, Größen- und Zeitlimit, XML ohne
  Entity-Deklarationen.
- **Kanban in den UI-Layer** (`UiKanban`, offener Punkt seit Session 1): Ziehen, Auswahlfeld je Karte,
  Tastatur, Live-Ansagen, Zurückrollen, nur lesend, gesperrte Spalten. Das Berater-CRM nutzt es.
- **C1–C3 – Mini-CRM der Teams** (Layer `leads`, aus dem Entwurf): Kontakte mit Organisation, Rolle,
  Art, E-Mail, Telefon, nächstem Schritt, Notizen und Aktivitäten; Liste mit Suche, Filtern,
  Sortierung und Seiten; eigene Pipeline je Team als Kanban mit sechs vorgeschlagenen Phasen; Reiter
  „Kontakte“ auf der Teamseite und lesende Seiten für das Beratungsteam. Datenklasse `personal`,
  keine Kontextquelle für den Assistenten, Hinweis zur Datensparsamkeit auf der Seite.
- **B8 – Betreuungsphasen** (`/admin/betreuungsphasen`): anlegen, umbenennen, sortieren, leere
  entfernen; Teams behalten ihre Phase; Protokolleintrag `admin.phase.updated`. Der Editor ist der
  neue `UiListEditor`, den auch die Pipeline der Teams nutzt; `planColumns` berechnet die Änderungen.
- **Doku:** ADR 0018 und 0019, READMEs von `news`, `leads`, `admin`, `ui`, `crm`, `assistant`,
  `docs/domain.md` (51 Tabellen, Regeln 15 und 18–22), `docs/permissions.md`, `AGENTS.md`,
  `BACKLOG.md`, `CHANGELOG.md`.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 240 Unit-Tests (Session 4: 214); i18n-Prüfung: 1868 Schlüssel, 1913 Verwendungen                                                                                                                                                                                                                                           |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 223 Tests (Session 4: 192) – neu u. a. Opt-in nur für externe Modelle, News (Rechte, Mandanten, Abruf-Lauf gegen lokalen Testserver, Zusammenfassung, Weiterleiten, Kalender), Kontakte (Rechte je Rolle und Team, fremde Organisation, Pipeline, Kanban-Reihenfolge, Aktivitäten), Betreuungsphasen                       |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 35 Tests in 5,8 min (Session 4: 29) – neu: News kuratieren, zusammenfassen und weiterleiten, Feed im Hintergrund abrufen, Förderhinweise beim Team; Kontakte anlegen, Pipeline einrichten, ohne Ziehen verschieben, Aktivität erfassen, lesende Sicht des Beratungsteams; Betreuungsphasen konfigurieren; 63 axe-Prüfungen |

Die Oberflächen wurden über die Browser-Tests (Playwright mit axe, Rollen Admin, Berater:in und
Gründer:in) durchgeklickt, nicht zusätzlich von Hand. Echte Feeds aus dem Internet wurden nicht
abgerufen – nur lokale Testserver (Unit-, Integrations- und Browser-Tests über
`NEWS_FETCH_PRIVATE_HOSTS=127.0.0.1`).

## Entscheidungen

- **O4 → ADR 0018**, **O13 → bleibt**, O14 offen (siehe oben).
- **Fremde Server ruft nur der Server ab** (ADR 0019), nie der Browser, nur über den abgesicherten
  Abrufer; gespeichert werden Titel, Link, Auszug (höchstens 500 Zeichen) und Zusammenfassung, nie der
  Volltext. Wird eine Quelle gelöscht, bleiben übernommene Meldungen erhalten.
- **Kontakte nur für das eigene Team**: Der Navigationseintrag gilt nur Gründer:innen
  (`leads.contact.manage`), das Beratungsteam kommt über die Teamseite und liest nur.
- **Pipeline als Ganzes speichern** (`PUT …/stages`): einfacher als Einzeländerungen, eine
  Transaktion; Kontakte entfernter Phasen verlassen die Pipeline. Bei den Betreuungsphasen dagegen
  lehnt der Server das Entfernen einer Phase mit Teams ab (409), statt Teams stillschweigend
  „ohne Phase“ zu stellen.
- **Gemeinsame Bausteine in den UI-Layer** (`UiKanban`, `UiListEditor`, `ui/shared/kanban.ts`) statt
  einer Abhängigkeit `crm ← leads`.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **Testdaten-Kollision:** Der Briefing-Test legte Matrix-Zeilen an, die ein anderer Test schon
  hatte – Fixture `releaseClasses` mit Upsert und Wiederherstellung.
- **Atom-Titel wie `Wettbewerb <2027>`** verschwanden im Tag-Filter – entfernt werden nur noch echte
  Tags (`<buchstabe…>`, `<!…>`).
- **Geschütztes Leerzeichen** im Quelltext eines regulären Ausdrucks (ESLint) – als ` ` geschrieben.
- **Nicht existierende Design-Tokens und Klassen** (`--kern-typography-font-weight-semibold`,
  `ui-break`) – ersetzt.
- **Browser-Tests:** Felder geschlossener Dialoge tragen dieselben Beschriftungen wie das Formular auf
  der Seite, und optionale Felder heißen „… – optional“ – Abfragen über Rolle und Muster statt
  `getByLabel(…, { exact: true })`.

## Offen / bekannte Lücken

- **B5** (Personen und Hochschulen) und **B7** (gespeicherte Tabellenansichten) – verschoben.
- **News:** kein Proxy für ausgehende Anfragen (T17), keine Mail beim Weiterleiten (H15), keine
  Kontextquelle für den Assistenten (H16), keine Vorschläge passender Teams (H17); echte Feeds nicht
  geprüft.
- **Kontakte:** nächste Schritte noch nicht im Kalender und auf der Startseite (C4), keine Löschfristen
  und kein Auskunftsexport (C5), kein Hinweis im Reifegrad (C6), kein Import.
- **T15** (Claude und Mistral gegen echte Dienste) weiterhin offen; **O1** und **O14** offen.

## Arbeitsweise in dieser Session

Durchgehend nacheinander, ohne parallele Agents; ein Commit je Story bzw. Umbau. Der Kontext wurde
einmal zusammengefasst, die Arbeit lief danach ohne Bruch weiter.

## Nächster Schritt (Empfehlung für Session 6)

1. Wie geplant **Preismodell und Finanzplanung** (G1–G4, Layer `finance`, Entwurf liegt vor).
2. Kleine Nachzügler, wenn Zeit bleibt: C4 (nächste Schritte im Kalender), H15/H16 (News an Teams),
   B7 (gespeicherte Tabellenansichten).
3. O14 mit der Datenschutzbeauftragten klären; T15 mit Testschlüsseln prüfen.
