# Session 1 – Fundament und lauffähiger Prototyp

- **Datum:** 2026-11-27 bis 2026-11-28
- **Ziel:** Architektur, Konventionen und Dokumentation anlegen; klickbaren Prototyp mit Schwerpunkt
  Reifegrad (IRL) liefern.

## Erledigt

- **Fundament:** pnpm-Workspace, Nuxt 4 mit 14 Layern, Modul-Registry, Docker Compose, Tooling
  (ESLint, Prettier, Husky, commitlint), Dockerfile, Backup-/Restore-Skripte.
- **Kern:** Mandantentrennung mit RLS und eigener Laufzeit-Rolle, Better Auth, Policy-Schicht,
  Request-Kontext, Sicherheits-Middleware (CSP mit Nonce, CSRF, Rate-Limit), Aufgaben, Demo-Daten für
  zwei Organisationen.
- **UI:** KERN UX lokal gebündelt, Basiskomponenten, Shell mit rollenbasierter Navigation, Theming je
  Organisation mit Kontrastprüfung, eigene SVG-Diagramme.
- **Reifegrad:** vollständig – Modell, Admin-Maske, Wizard für Selbst- und Fremdbewertung, Vergleich,
  Verlauf, Vorschläge (Regeln und KI), Freigabe, Aufgaben.
- **CRM, Wissensdatenbank, Administration, KI-Assistent:** Basisumfang laut Auftrag.
- **Platzhalter:** sieben Module mit Entwurf, Rechten, Navigation und Leerzustand.
- **Dokumentation:** `AGENTS.md`, `BACKLOG.md`, 12 ADRs, `docs/domain.md`, `docs/permissions.md` (generiert).

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                              |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, Unit-Tests)              | grün, 127 Unit-Tests                                                                                                                                                                                                  |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 107 Tests – u. a. Mandantentrennung, Rechte je Rolle, Bewertungsablauf, Datenklassen-Policy, Eskalation                                                                                                         |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 11 Tests – IRL-Ablauf, Mandantentrennung, Assistent, Branding, Einladung, Kanban, Kalender, Wissenssuche; axe-Prüfungen auf 21 Ansichten; keine Anfrage verlässt den eigenen Ursprung; CSP ohne `unsafe-inline` |
| Docker                                                      | Image baut, Container startet gesund (`docker compose --profile app up`)                                                                                                                                              |
| Backup                                                      | `pnpm backup` und Wiederherstellung in eine Testdatenbank geprüft                                                                                                                                                     |

## Entscheidungen

Siehe `docs/adr/`. Abweichungen vom vorgegebenen Stack:

1. **SeaweedFS statt MinIO** lokal – die MinIO-Images waren nicht abrufbar (ADR 0010).
2. **TypeScript 6.0 und Node 24** statt der jeweils neuesten Version – Toolchain bzw. Nuxt unterstützen
   TypeScript 7 und Node 25 nicht (ADR 0001).
3. **Eigene Diagramm-, Kanban- und Kalender-Komponenten** statt Bibliotheken – wegen strikter CSP und
   Barrierefreiheit (ADR 0008). Für die Tabelle wird TanStack Table genutzt.
4. **Eigene KI-Provider-Schnittstelle** statt Vercel AI SDK; Claude über das offizielle SDK (ADR 0006).
5. **pg-boss und Yjs noch nicht im Einsatz** (ADR 0012, 0007); Embeddings vorbereitet, aber leer (ADR 0011).

## Was der Browser-Test aufgedeckt hat (und behoben wurde)

- Die Organisationsfarbe griff nicht, weil das Theme dieselbe CSS-Spezifität wie die Standardwerte hatte.
- Die Aktionsschaltflächen der Vorschläge überlappten sich (KERN-Buttons schrumpften in Flex-Zeilen).
- Die Reihenfolge der Vorschläge sprang nach dem Bearbeiten.
- Der Chat-Verlauf verlor durch `role="log"` seine Listensemantik (axe-Befund).
- Teilweise Einwilligungen (`PUT /api/assistant/consent`) wurden abgelehnt, weil Zod 4 bei
  `z.record` mit Enum-Schlüsseln alle Schlüssel verlangt.

Lehre: API- und Integrationstests allein reichen nicht – jede neue Oberfläche bekommt mindestens einen
Browser-Test.

## Offen / bekannte Lücken

- Nicht im Browser geprüft: Drag & Drop im Kanban, Termin- und Team-Dialoge, Artikel-Formular und
  Import-Oberfläche, Logo-Upload, Modul-Schalter, Modell-Maske, KI-Einstellungen (Schuld T1). Diese
  Teile sind über API bzw. Integrationstests geprüft.
- Nur mit dem Demo-Modell geprüft: Die Adapter für lokale Modelle, Mistral und Claude sind
  geschrieben und typgeprüft, aber nicht gegen echte Dienste gelaufen.
- Der S3-Treiber ist konfiguriert, aber nicht zur Laufzeit geprüft (T11).
- Passwort-Reset-Seiten, 2FA, SSO, Org-Wechsel, Super-Admin fehlen (Epic I).
- Hintergrundjobs, Streaming, Embeddings, Digest, News fehlen (Epic H, T3, T5).
- Impressum und Datenschutz zeigen abgemeldeten Besucher:innen nur einen Hinweis (L2).
- Keine manuelle Screenreader-Prüfung; axe deckt nur automatisch prüfbare Kriterien ab (M1).

## Arbeitsweise in dieser Session

Drei Module (CRM, Wissensdatenbank, Administration) entstanden parallel in eigenen Git-Worktrees und
wurden danach zusammengeführt. Das parallele Arbeiten hat zweimal das Nutzungslimit des Kontos
ausgeschöpft und die Session unterbrochen; der CRM-Stand wurde deshalb im Hauptstand übernommen und
dort fertig geprüft. Für künftige Sessions: höchstens ein paralleler Strang, lieber nacheinander.

## Nächster Schritt (Empfehlung für Session 2)

1. Offene Fragen O1 (Modell-Lizenz) und O3 (KI-Anbieter) klären lassen.
2. Schulden T1 und T2 abbauen: fehlende Browser-Tests, Prüfung der Übersetzungsschlüssel.
3. **Business Model Canvas**: erst Canvas mit Versionen (F1, F2, F4), dann Echtzeit mit Yjs (F3).
