# ADR 0020: Finanzplanung – Geldbeträge, Szenarien, Diagramm und Export

- **Status:** angenommen
- **Datum:** 2026-11-29 (Session 6)
- **Ergänzt:** ADR 0008 (KERN UX und UI-Bibliotheken), ADR 0009 (Sicherheit im Browser)

## Kontext

Das Modul `finance` (G1–G4) lässt Gründungsteams Preise kalkulieren und Umsatz, Kosten und
Liquidität über drei bis fünf Jahre planen, drei Szenarien vergleichen und alles als XLSX oder CSV
exportieren. Dafür waren fünf Fragen zu entscheiden:

1. Wie werden Geldbeträge und Prozentsätze gespeichert und gerundet?
2. Wie entstehen Monatswerte – eingegeben oder berechnet?
3. Wie unterscheiden sich die Szenarien von der Basis?
4. Womit wird das Szenario-Diagramm gezeichnet (ADR 0008 nannte ECharts als Option)?
5. Womit entstehen XLSX und CSV, ohne Formel-Injektion und ohne neue Abhängigkeit?

## Entscheidung

- **Geld in ganzen Cent, Sätze in Basispunkten.** Beträge sind `bigint` (im Code `number`, Grenze
  `MAX_CENTS` = 10 Mrd. €), Prozentsätze ganze Basispunkte (19 % = 1900). Gerundet wird
  kaufmännisch (halb weg von null) an genau einer Stelle (`roundDiv` in `shared/money.ts`) – je
  Monatswert, nie auf Summen. Eingaben in deutscher Schreibweise („1.250,50 €“) liest `parseEuro`.
- **Positionen beschreiben ihre Berechnung, nicht ihre Werte.** Eine Position hat eine Quelle
  (`jsonb`): gleichbleibender Betrag (Rhythmus, Zeitraum, Steigerung je Monat oder Jahr), einmalige
  Zahlung, Menge × Preis aus einer Kalkulation oder einzeln eingegebene Monatswerte. Die Monatswerte
  berechnet `projectPlan` (`shared/plan.ts`) – eine reine Funktion, die der Browser für die Anzeige
  und der Server für den Export nutzen. So bleiben Planung und Export gleich, und eine Änderung des
  Zeitraums braucht keine Datenmigration.
- **Szenarien als Abweichung von der Basis.** Gespeichert wird nur die Basis; „vorsichtig“ und
  „optimistisch“ sind je drei Stellschrauben am Plan: Umsatz und Absatz in Prozent, Kosten in Prozent,
  Verzögerung des Markteintritts in Monaten (Vorgabe 80 %/110 %/3 und 120 %/100 %/0). Mengenabhängige
  Kosten folgen dem Absatz; Investitionen und Finanzierung bleiben gleich. Kennzahlen je Szenario:
  Kapitalbedarf (tiefster kumulierter Betriebs- und Investitionssaldo), Finanzierungslücke (tiefster
  Kontostand unter null), Gewinnschwelle (erster Monat, ab dem das Ergebnis nicht mehr negativ wird).
- **Eigenes SVG-Liniendiagramm** (`UiLineChart` im UI-Layer) statt ECharts: bis zu drei Reihen,
  unterschieden durch Farbe, Linienart und Markerform, mit Beschriftung am Linienende, Fadenkreuz mit
  allen Werten eines Monats, Pfeiltasten-Bedienung mit Ansage und Textalternative; dazu immer Legende
  und Tabellenansicht. Die dritte Reihenfarbe `--gp-series-3` (#17a070) ergänzt das geprüfte Paar aus
  ADR 0008; die drei Farben bestehen die Prüfung auf Farbfehlsichtigkeit und haben mindestens 3 : 1
  Kontrast zum Hintergrund.
- **XLSX und CSV ohne Bibliothek.** Ein kleiner ZIP-Schreiber (`node:zlib`, `deflateRawSync`,
  `crc32`) und ein XLSX-Schreiber mit wenigen festen Formaten (Euro, Prozent, Ganzzahl, fett,
  Überschrift), Spaltenbreiten und fixierten Kopfzeilen. **Text wird immer als Inline-String
  geschrieben, nie als Formel** – Inhalte von Nutzer:innen können in der Tabelle keine Formel werden.
  Die Arbeitsmappe enthält Übersicht, je Szenario die Monatswerte, Jahressummen, Positionen mit ihrer
  Berechnung und die Preise. Die CSV-Datei enthält ein Szenario für deutsche Tabellenprogramme:
  Semikolon, Dezimalkomma, UTF-8 mit BOM, CRLF; Zellen, die wie eine Formel beginnen
  (`= + - @`, Tab, CR), bekommen ein vorangestelltes `'`. Der Download kommt vom Server als
  `attachment` mit `nosniff` und `no-store`; die Texte liest der Server aus der `de.json` des Layers.
- **Vereinfachte Planung, offen gesagt:** Nettobeträge ohne Umsatzsteuer, Ertragsteuern und
  Abschreibungen; Zahlungen fallen in den geplanten Monat. Seite und Export weisen darauf hin.

## Alternativen

- **Beträge als `numeric` mit Nachkommastellen:** genauer bei Zwischenschritten, aber in
  JavaScript nur über Dezimal-Bibliotheken sicher; ganze Cent reichen für eine Gründungsplanung.
- **Monatswerte speichern** (Entwurf aus Session 1): einfache Abfragen, aber jede Änderung von
  Zeitraum, Steigerung oder Preis müsste alle Werte neu schreiben; Szenarien wären Kopien, die
  auseinanderlaufen.
- **Szenarien als vollständige Kopien:** flexibler, aber das Team pflegt drei Pläne statt einen;
  der Vergleich wäre schwerer zu deuten.
- **ECharts oder Chart.js:** viel Funktionsumfang, aber Inline-Styles bzw. Canvas kollidieren mit der
  CSP (`style-src 'self'`) und machen Barrierefreiheit aufwendig; gebraucht wird nur ein Linientyp.
- **SheetJS oder ExcelJS:** vollständige XLSX-Unterstützung, aber große Abhängigkeiten (SheetJS nicht
  mehr über npm aktualisiert); für einen reinen Export genügen rund 250 Zeilen eigener Code.

## Konsequenzen

- Keine neue Abhängigkeit; ZIP und XLSX sind mit Unit-Tests abgesichert (Rücklesen mit CRC-Prüfung)
  und mit openpyxl und LibreOffice geprüft.
- Der Export kann keine Formeln enthalten – wer in Excel weiterrechnen will, rechnet auf den Werten.
- Umsatzsteuer-Zahllast, Zahlungsziele, Steuern, Abschreibungen und Darlehen mit Tilgungsplan fehlen
  noch (siehe `BACKLOG.md`, G5 ff.).
- Weitere Diagramme der Plattform können `UiLineChart` nutzen; mehr als drei Reihen sind bewusst
  nicht vorgesehen.
