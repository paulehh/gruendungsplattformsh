# Session 6 – Preismodell und Finanzplanung

- **Datum:** 2026-11-29
- **Ziel:** Epic G (Layer `finance`): Preise kalkulieren (G1), Umsatz, Kosten und Liquidität über
  drei bis fünf Jahre planen (G2), Szenarien vergleichen (G3), Export als XLSX und CSV (G4).

## Erledigt

- **G1 – Preise kalkulieren:** Kalkulationen je Team mit variablen Kosten je Einheit (bis 30
  Positionen), Methode Aufschlag, Marge oder fester Preis, Umsatzsteuer 0/7/19 %, Fixkosten und
  Annahmen (bis 20). `calculatePrice` liefert Netto- und Bruttopreis, Deckungsbeitrag, Marge,
  Aufschlag und Gewinnschwelle in Einheiten; der Dialog rechnet beim Tippen mit und warnt, wenn der
  Preis die Kosten nicht deckt. Eingaben in deutscher Schreibweise (`parseEuro`, `parsePercent`).
- **G2 – Finanzplanung:** ein Plan je Team (Startmonat, 36/48/60 Monate, Anfangsbestand) mit
  Positionen für Umsatz, Kosten, Investition und Finanzierung. Eine Position speichert ihre Regel
  (`recurring`, `once`, `units`, `manual`), die Monatswerte berechnet `projectPlan` – im Browser und
  für den Export dieselbe Funktion. Kennzahlen, Warnung bei Finanzierungslücke, Positionen je Art mit
  Jahressummen und Reihenfolge per Schaltflächen, Jahresübersicht, Monatswerte je Planjahr,
  Hinweis auf die vereinfachte Planung.
- **G3 – Szenarien:** vorsichtig und optimistisch als Abweichung von der Basis (Umsatz und Absatz in
  %, Kosten in %, Verzögerung des Markteintritts); mengenabhängige Kosten folgen dem Absatz. Neues
  `UiLineChart` (SVG, drei Reihen mit Farbe, Linienart und Markerform, Beschriftung am Linienende,
  Fadenkreuz, Pfeiltasten mit Ansage) mit Legende und Tabellenansicht; dritte Diagrammfarbe
  `--gp-series-3`, mit dem Palette-Prüfskript auf Farbfehlsichtigkeit und Kontrast geprüft.
- **G4 – Export:** Arbeitsmappe (Übersicht, je Szenario die Monatswerte, Jahre, Positionen mit
  Berechnung, Preise) und CSV eines Szenarios (Semikolon, Dezimalkomma, BOM, CRLF). Eigener ZIP- und
  XLSX-Schreiber auf `node:zlib`; Text nur als Inline-String, CSV-Zellen mit Formelanfang bekommen
  ein `'`. Download als `attachment` mit `nosniff` und `no-store`.
- **Reiter „Finanzen“ der Teamseite:** Kennzahlen des Basis-Szenarios und kalkulierte Preise.
- **Demo-Daten:** SolarSense mit zwei Kalkulationen und elf Positionen (Finanzierungslücke im
  neunten Monat, Business Angel danach), HafenLogik mit einer Kalkulation; MediTrack bleibt leer.
- **Doku:** ADR 0020, READMEs von `finance` und `ui`, `docs/domain.md` (54 Tabellen, Regeln 23–25),
  `docs/permissions.md`, `AGENTS.md`, `BACKLOG.md` (G5–G8, O15), `CHANGELOG.md`.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                                                     |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 287 Unit-Tests (Session 5: 240) – neu: Geld und Eingaben, Preiskalkulation, Monate, Quellen, Projektion, Szenarien, Kennzahlen, ZIP/XLSX/CSV; i18n-Prüfung: 2175 Schlüssel, 2199 Verwendungen                                          |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 237 Tests (Session 5: 223) – neu: RLS ohne Kontext, fremde Organisation (404), Lesen durch Beratung, Schreiben nur durch das eigene Team, Grenzen und Fehlercodes, Kalkulation in Benutzung, Export                                    |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 37 Tests in 2,9 min (Session 5: 35) – neu: Gründerin kalkuliert, plant, vergleicht Szenarien (Diagramm per Tastatur, Tabellenansicht) und exportiert XLSX und CSV; Beratung liest auf Teamseite und Finanzseite; 10 neue axe-Prüfungen |
| Export von Hand                                             | Datei aus dem Dev-Server mit openpyxl gelesen (7 Blätter, Formate, fixierte Kopfzeilen) und mit LibreOffice nach CSV und PDF umgewandelt; CSV mit BOM, Semikolon und Dezimalkomma geprüft                                                    |

Durchgeklickt im Browser (Screenshots über Playwright): Gründerin (Kalkulation, Planung, Position,
Szenarien mit Tooltip, Export-Dialog, Downloads) und Berater (Reiter „Finanzen“ der Teamseite); die
lesende Finanzseite des Beratungsteams nur über den Browser-Test.

## Entscheidungen (ADR 0020)

- **Cent und Basispunkte**, Rundung an einer Stelle (halb weg von null) je Monatswert.
- **Regeln statt Monatswerte speichern:** Zeitraum, Steigerung oder Preis lassen sich ändern, ohne
  Daten umzuschreiben; Browser und Export rechnen mit demselben Code.
- **Szenarien als drei Stellschrauben** an der Basis statt kopierter Pläne.
- **Eigenes SVG-Diagramm** statt ECharts (CSP, Barrierefreiheit, nur ein Diagrammtyp gebraucht).
- **XLSX/CSV ohne Bibliothek:** keine neue Abhängigkeit, keine Formeln im Export.
- **Navigationseintrag nur für Gründer:innen**; das Beratungsteam kommt über die Teamseite, liest und
  exportiert.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **Geschützte Leerzeichen und BOM als Zeichen im Quelltext:** Das Schreibwerkzeug setzte ` `,
  `﻿` u. a. als echte Zeichen ein – ESLint (`no-irregular-whitespace`) schlug an; als Escape
  geschrieben.
- **Fremdschlüssel `restrict`** hätte das Löschen eines Teams blockiert (Kaskade über den Plan) –
  `no action`; das Löschen einer Kalkulation in Benutzung lehnt der Service mit 409 ab.
- **Zähl-Unterabfrage für „in Positionen verwendet“** lieferte immer 0, weil Drizzle Spalten in
  Einzeltabellen-Abfragen nicht qualifiziert – getrennte, gruppierte Abfrage.
- **Nicht existierende KERN-Tokens, Klassen und Icons** (`ui-block`, `sell`) – ersetzt.
- **Browser-Test:** optionale Felder heißen „… – optional“ (wie in Session 5 notiert).

## Offen / bekannte Lücken

- **G5** Umsatzsteuer-Zahllast, Zahlungsziele, Ertragsteuern, Abschreibungen, Darlehen mit
  Tilgungsplan – die Planung ist bewusst vereinfacht und sagt das.
- **G6** Kontextquelle für den Assistenten (Datenklasse `financial`, eigener Freigabebereich),
  **G7** Übersicht aller Teams für das Beratungsteam, **G8** Kalkulationen kopieren und sortieren.
- **O15:** Kennzahlen und Szenario-Vorgaben fachlich gegenlesen lassen.
- Weiterhin offen: B5, B7, C4–C6, H15–H17, T15, T17, O1, O14.

## Arbeitsweise in dieser Session

Nacheinander, ohne parallele Agents; ein Commit je Story. Der Kontext wurde einmal zusammengefasst,
die Arbeit lief danach ohne Bruch weiter. Die neue Browser-Spec lief zuerst mit einer temporären
Konfiguration gegen den Dev-Server, danach im vollständigen Lauf gegen den Produktions-Build.

## Nächster Schritt (Empfehlung für Session 7)

1. Wie geplant **Import/Export, DSGVO-Auskunft, Backup-Oberfläche** (J1–J4, K1–K3, M3) – der ZIP-
   Schreiber aus `finance` kann für Auskunfts- und Exportpakete in den Kern wandern.
2. Kleine Nachzügler: G6 (Finanzen im Assistenten), C4 (nächste Schritte im Kalender).
3. O14 und O15 klären; T15 mit Testschlüsseln prüfen.
