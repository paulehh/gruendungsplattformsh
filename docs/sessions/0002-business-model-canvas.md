# Session 2 – Business Model Canvas mit Versionen und Echtzeit

- **Datum:** 2026-11-28
- **Ziel:** Epic F (Business Model Canvas) – erst Canvas, Versionen und Kommentare, dann gleichzeitiges
  Arbeiten in Echtzeit (F1–F4); dazu die Schulden T1 (fehlende Browser-Tests) und T2 (Prüfung der
  Übersetzungsschlüssel).

## Erledigt

- **T2 – `pnpm i18n:check`** (Teil von `pnpm check`): prüft statische und dynamische Schlüssel
  (`t(\`…${x}\`)`als Muster),`*Key`-Eigenschaften, Fehlercodes aus Services (`errors.<code>`),
  doppelte Schlüssel über Layer hinweg und die Syntax jedes Textes mit dem vue-i18n-Compiler.
- **F1 – Canvas je Team:** neun Felder, Notizen hinzufügen (Eingabetaste), bearbeiten, löschen;
  Verschieben per Maus und **ohne Ziehen** über den Dialog (Feld und Position); klassisches Raster per
  Container-Query, darunter einspaltig in Lesereihenfolge; Übersicht für das Beratungsteam, Reiter auf
  der Teamseite, Weiterleitung für Gründer:innen mit einem Team.
- **F2 – Versionen:** benannte Schnappschüsse, Vergleich zweier Fassungen inkl. aktuellem Stand,
  Wiederherstellen mit automatischer Sicherung des vorherigen Stands.
- **F4 – Kommentare** des Beratungsteams je Feld; erledigt markieren können beide Seiten.
- **F3 – Echtzeit** (ADR 0007 jetzt angenommen): Yjs über einen eigenen WebSocket in Nitro;
  Rechteprüfung beim Verbinden und alle 60 Sekunden; jedes Update wird auf einer Kopie geprüft;
  Anwesenheit und Verbindungsstatus; Hinweise bei neuen Kommentaren und Wiederherstellungen;
  verzögertes Speichern; Wiederverbinden mit Abgleich; HTTP als Rückfallebene.
- **T1 – Browser-Tests** für alle in Session 1 offenen Oberflächen (`e2e/tests/forms.spec.ts`) und
  das Canvas mit zwei Personen gleichzeitig (`e2e/tests/canvas.spec.ts`).
- **Kern (bewusst klein):** `resolveContextFromHeaders` in `layers/core/server/utils/context.ts`
  (Kontext für den WebSocket-Handshake); `hideOptional` für `UiInput`/`UiSelect`; Seitennavigation
  bleibt unter der Kopfzeile stehen.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 154 Unit-Tests (Session 1: 127); i18n-Prüfung: 1243 Schlüssel, 1266 Verwendungen                                                                                                                                                                                     |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 130 Tests (Session 1: 107) – neu u. a. RLS der Canvas-Tabellen, Rechte je Rolle, Notizgrenze mit Rollback, Versionen, Kommentare, Räume mit mehreren Personen, lesende Verbindungen, abgelehnte Updates, Offline-Änderungen, erneute Rechteprüfung                   |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 21 Tests (Session 1: 11) – neu: Canvas (Anlegen, Verschieben ohne Ziehen, Versionen, Team und Beratung gleichzeitig) und alle bisher ungeprüften Formulare; 35 axe-Prüfungen; keine Anfragen an fremde Ursprünge; WebSocket funktioniert unter der strengen CSP      |
| Browser, von Hand                                           | Canvas mit drei Personen gleichzeitig (Lena und Tarek von SolarSense, Beratung Jonas Petersen): Notiz erscheint sofort beim anderen, Bearbeitung kommt bei Team und Beratung an, neuer Kommentar aktualisiert die Schaltfläche des Teams, nach Neuladen alles gespeichert. |

## Entscheidungen

- **Yjs-Zustand als einzige Quelle der Wahrheit** schon in F1, obwohl Echtzeit erst in F3 kam – so
  brauchte F3 keine Datenmigration. Die JSON-Spalte `content` ist nur abgeleitet.
- **Notizen als Y.Map mit Bruch-Index statt Y.Array je Feld:** Verschieben ändert zwei Werte statt
  Löschen und Einfügen – gleichzeitiges Verschieben erzeugt keine Kopien, Verschieben und Bearbeiten
  derselben Notiz bleiben beide erhalten.
- **Ablehnungen als Close-Code nach dem Upgrade** (4401/4403/4404), weil Browser den HTTP-Status eines
  gescheiterten WebSocket-Handshakes nicht sehen; fremde `Origin` werden direkt mit 403 abgewiesen.
- **Abgelehntes Update → Board neu laden:** Spätere Yjs-Updates eines Clients bauen auf seinen
  früheren auf; nach einer Ablehnung würden sie nie mehr angewendet. Der Browser verwirft deshalb seine
  Kopie und lädt den gespeicherten Stand.
- **Notizgrenze mit Toleranz beim Zusammenführen:** lokal höchstens 40 je Feld, serverseitig beim
  Zusammenführen 50 – zwei Personen, die gleichzeitig die letzte freie Notiz anlegen, verlieren nichts.
- **Kleine Kern-Änderungen** statt Umwegen (siehe oben); jeweils ohne Verhaltensänderung für
  bestehende Module außer den behobenen Fehlern.

## Was die Browser-Tests aufgedeckt haben (und behoben wurde)

- **Wissenssuche lief nicht**, solange ein Filter auf „Alle …“ stand: Die Filter waren als `required`
  markiert, nur um den Zusatz „– optional“ zu unterdrücken; der Browser blockierte das Formular. Der
  alte Test bemerkte es nicht, weil der gesuchte Artikel zufällig ungefiltert auf Seite 1 stand. Neu:
  Prop `hideOptional`, die CRM-Filter nutzen es auch (Screenreader sagten dort „erforderlich“ an).
- **Navigation unter der Kopfzeile:** Beim Scrollen rutschten Links teilweise unter die fixierte
  Kopfzeile – axe meldete zu kleine Klickziele (WCAG 2.5.8). Die Navigation ist jetzt „sticky“.
- **Lifecycle-Hooks nach `await`** im Composable des Canvas: Vue verlor die Komponente, die
  WebSocket-Verbindung startete nie. Hooks stehen jetzt vor dem ersten `await`.
- **KERN-Schaltflächen mit `.kern-sr-only`-Text** werden quadratisch (40 px) – Konvention in
  `AGENTS.md` ergänzt (`aria-label` statt versteckter Span).
- Testseitig: `getByText('Gespeichert.')` passte ohne `exact` auch auf „… nicht gespeichert.“ – der
  Test wartete nicht auf das Speichern (Hinweis in `AGENTS.md`).

## Offen / bekannte Lücken

- **Mehrere App-Instanzen:** Räume leben im Speicher einer Instanz (M8).
- **Kein Nachrichten-Limit** je WebSocket-Verbindung, nur ein Größenlimit je Nachricht (M9).
- **Assistent kennt das Canvas noch nicht** (F6) – braucht einen eigenen Opt-in-Bereich.
- Kein Hinweis auf neue Kommentare außerhalb des Canvas (F7), kein Druck/PDF (F8), weitere Vorlagen (F5).
- Offline-Verhalten im Browser nur über Integrationstests (Sync-Client mit In-Memory-Socket) geprüft,
  nicht mit echter Netztrennung.
- Weiterhin offen: **O1** (Lizenz/Marke des Reifegrad-Modells) und **O3** (zulässige KI-Anbieter, AV-Verträge).

## Arbeitsweise in dieser Session

Durchgehend nacheinander, ohne parallele Agents. Jede Story mit eigenem Commit; die Echtzeit-Schicht
wurde zuerst framework-unabhängig (Raumverwaltung, Sync-Client mit austauschbarem Socket) gebaut und
gegen echtes PostgreSQL getestet, bevor sie an Nitro und den Browser angebunden wurde.

## Nächster Schritt (Empfehlung für Session 3)

1. O1 und O3 entscheiden lassen.
2. **Schutzrechte** mit Fristen im Kalender (E1–E4, B6 iCal) wie geplant.
3. Kleine Canvas-Nacharbeiten, falls Zeit bleibt: F7 (Hinweis auf neue Kommentare) und F6 (Assistent).
