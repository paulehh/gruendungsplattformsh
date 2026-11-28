# ADR 0008: KERN UX, Theming und Auswahl der UI-Bibliotheken

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Die Oberfläche soll auf KERN UX aufbauen, je Organisation gestaltbar und nach WCAG 2.2 AA bedienbar
sein – ohne CDNs und mit einer Content Security Policy ohne Inline-Styles.

## Entscheidung

- **KERN UX:** Paket `@kern-ux/native` (Version 2.9, Lizenz **EUPL-1.2**), lokal gebündelt inklusive der
  Schrift Fira Sans. Eigene Vue-Komponenten (`Ui*`) im Layer `ui` kapseln das KERN-Markup.
- **Icons:** Material Symbols (`@material-symbols/svg-400`, Apache-2.0) als eingebettete SVGs über eine
  kleine Registry – dieselbe Familie wie in KERN, aber mit vollem Umfang.
- **Theming:** Die Primärfarbe einer Organisation wird serverseitig geprüft (Kontrast ≥ 4,5 : 1 auf
  Weiß und für die Schrift auf der Farbe) und als **Stylesheet** (`/api/branding/theme.css`) auf die
  KERN-Tokens abgebildet. Der Selektor `html:root` schlägt die Standardwerte unabhängig von der
  Ladereihenfolge.
- **Diagramme:** eigene SVG-Komponenten (Radar, Hantel-Vergleich, kleine Verlaufsdiagramme). Zwei
  Reihen unterscheiden sich durch Farbe, Linienart und Markerform; die Farben sind ein festes, auf
  Farbfehlsichtigkeit geprüftes Paar und bewusst nicht die Organisationsfarbe. Jedes Diagramm hat
  eine Tabellenansicht.
- **Datentabelle:** TanStack Table 9 (headless) mit serverseitigem Sortieren, Filtern, Blättern.
- **Kanban:** eigene Komponente mit nativem Drag & Drop und einer Alternative ohne Ziehen
  (Auswahlfeld, Tastatur) nach WCAG 2.5.7.
- **Kalender:** eigene Monatsansicht als semantische Tabelle plus Liste.
- **Markdown:** markdown-it mit abgeschaltetem HTML.

## Alternativen

- ECharts oder Chart.js: sinnvoll für die Finanzplanung (Session 6); für zwei kleine Diagrammtypen
  überdimensioniert und mit Inline-Styles bzw. Canvas schwerer barrierefrei und CSP-konform.
- FullCalendar: fügt Styles zur Laufzeit ein und kollidiert mit der strikten CSP.
- Drag-&-Drop-Bibliothek: die Alternative ohne Ziehen ist ohnehin Pflicht; neu bewerten, sobald
  Sortieren innerhalb einer Spalte gebraucht wird.

## Konsequenzen

- Keine Inline-Styles: kein `:style`, kein `v-show` auf serverseitig gerenderten Elementen.
- KERN-Buttons sind `inline-flex`; in Flex-Zeilen dürfen sie nicht schrumpfen (globale Regel gesetzt).
- Der Dunkelmodus ist abgeschaltet (`data-kern-theme="light"`), bis die Kontrastprüfung beide Modi
  abdeckt (L4).
