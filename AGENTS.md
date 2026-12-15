# AGENTS.md – Arbeitsanweisung für Coding Agents

> Hauptdokument für jede Session. Knapp halten, aktuell halten. Menschen lesen zuerst `README.md`.

## 1. Projektziel

Die Gründungsplattform unterstützt die **Gründungsberatung an Hochschulen**: Beratungsteams betreuen
Gründungsteams, Gründungsteams arbeiten an ihrem Vorhaben. Kern ist das **Readiness-Modell**
(Innovation Readiness Level: 6 Dimensionen × 9 Stufen) mit Selbst- und Fremdbewertung, Vergleich und
Maßnahmen fürs nächste Level. Dazu kommen CRM, Wissensdatenbank, KI-Assistent und weitere Fachmodule.
Die Plattform ist **mandantenfähig** (strikt getrennte Organisationen mit eigenem Branding) und wird
**DSGVO-konform on-premise oder bei deutschen Hostern** betrieben – ohne CDNs und Drittanbieter-Requests.
Jedes Fachmodul ist ein eigener Nuxt-Layer, damit neue Module ohne Eingriff in den Kern entstehen.

## 2. Session-Ritual

1. **Start:** `AGENTS.md`, `BACKLOG.md` und das letzte Protokoll in `docs/sessions/` lesen. Ziel der
   Session festlegen: 1 Epic bzw. wenige zusammenhängende Stories.
2. **Arbeit:** kleine, getestete Schritte; Conventional Commits (`feat(readiness): …`). Nacheinander
   arbeiten: parallele Sub-Agents haben in Session 1 zweimal das Nutzungslimit ausgeschöpft – höchstens
   einen parallelen Strang starten und vorher committen.
3. **Ende:** `pnpm check`, `pnpm test:integration` und `pnpm test:e2e` grün, Status in `BACKLOG.md` aktualisieren,
   Protokoll `docs/sessions/NNNN-titel.md` schreiben, `CHANGELOG.md` ergänzen, ADR bei
   Grundsatzentscheidungen, `AGENTS.md` anpassen, wenn sich Konventionen geändert haben.

## 3. Architektur in Kürze

- **Nuxt 4 / Vue 3 / TypeScript strict**, Server-API über Nitro. Root = dünne App-Shell.
- **Layer = Modul.** `layers/*` wird von Nuxt automatisch registriert. `core` (Mandanten, Auth,
  Rechte, Teams, Aufgaben) und `ui` (KERN UX, Basiskomponenten, Shell) sind die Basis.
- **PostgreSQL + Drizzle.** Jede fachliche Tabelle hat `organization_id` **und** eine
  Row-Level-Security-Policy. Die App verbindet sich als Rolle ohne RLS-Bypass; der Org-Kontext wird
  pro Transaktion gesetzt (`withTenant`).
- **Eine Policy-Schicht** (`layers/core/shared/policy.ts`) entscheidet alle Rechte – für UI, API und
  KI-Assistent. Module deklarieren ihre Rechte in `module.ts`.
- **Modul-Registry:** `layers/<modul>/module.ts` (Navigation, Rechte, Team-Tabs, Dashboard-Widgets,
  Feature-Flag) wird automatisch zu `#gp/modules` gebündelt.
- **Module je Gründungsteam (ADR 0029):** `teamToggleable: true` in `module.ts` heißt: Gründer:innen
  sehen das Modul nur für Teams, für die die Beratung es freigeschaltet hat (`team_module`); die
  Beratung sieht immer alles. Die Policy setzt das durch (`Actor.moduleTeamIds`): Team-Rechte des
  Moduls gelten nur für diese Teams – Rechte auf Teamdaten daher immer mit Team-Reichweite. Eigene
  Teams in der Oberfläche über `teamsWithModule(modul)` (`usePermissions`, `ctx`), nicht
  `session.teams`; Jobs und Prüfungen ohne Kontext der Gründer:innen über `teamIdsWithModule`.
- **Layer heute:** `core`, `ui`, `readiness`, `crm`, `knowledge`, `assistant`, `admin`, `canvas`, `ip`,
  `news`, `leads`, `finance`, `transfer` (Datenexport, Datenauskunft), `backup` (Stand der Sicherungen),
  `platform` (Plattformbetrieb/Super-Admin unter `/plattform`, ADR 0024).
- **Echtzeit:** Yjs über einen eigenen WebSocket je Modul (`defineWebSocketHandler`, ADR 0007); Vorbild
  ist `layers/canvas` (Räume in `server/services/rooms.ts`).
- **KI:** Alle Modellaufrufe laufen über `runAi` (`layers/assistant/server/services/ai.ts`), alle
  Embeddings über `runEmbedding` (`…/embeddings.ts`). Module melden Kontext über
  `registerAiContextSource` an und halten ihre Prompts in `server/prompts/`. `runAi` streamt mit
  `onText`, bricht mit `signal` ab und fragt mit `requires(allowed)` gar nicht erst, wenn nach dem
  Policy-Filter nichts Brauchbares übrig ist. Vor externen Anbietern pseudonymisiert es Namen und
  Kontaktdaten (ADR 0017) – Module tun dafür nichts. Prompts bleiben deutsch; die Antwortsprache
  hängt `runAi` an (Standard `ctx.locale`, für Inhalte der ganzen Organisation `locale:
ctx.organization.defaultLocale` übergeben, ADR 0028). Gestreamte Endpunkte antworten mit
  `sendAiStream` (Server-Sent Events `start`/`delta`/`done`/`error`, Vorbild
  `layers/assistant/server/api/assistant/teams/[id]/briefing.post.ts`). Zulässig sind nur Claude, Mistral
  und lokale Modelle (ADR 0015).
- **Erweiterungspunkte (ADR 0013):** Das anzeigende Modul besitzt die Registry, das Modul mit den Daten
  meldet sich an – `registerCalendarSource` und `registerDigestSource` (crm),
  `registerDimensionHintSource` (readiness), `registerAiContextSource` (assistant, Teamdaten),
  `registerAiSearchSource` (assistant, durchsuchbare öffentliche Quellen wie Förderprogramme),
  `registerKnowledgeEmbedder` (knowledge), `registerOrganizationSetup` (Kern: Startdaten einer neuen
  Organisation, z. B. das Readiness-Standardmodell). Quellen stehen in `server/services/`, ein Nitro-Plugin
  registriert sie; jede Quelle prüft die Rechte selbst. Vorbild: `layers/ip/server/services/integrations.ts`.
  Quellen für Layer _unter_ dem Assistenten (Kern, CRM) meldet der Assistent selbst an
  (`builtin-sources.ts`); ein neuer Freigabebereich braucht einen Eintrag in `CONSENT_AREAS`.
  KI-Kontext- und Suchquellen geben `visibleTo` an (`['team', 'advisory']` oder nur `['advisory']`,
  bei Bedarf je Angabe): Davon hängt ab, mit wem sich eine Unterhaltung teilen lässt (ADR 0026).
- **Datenexport (ADR 0021):** Jedes Modul mit Daten meldet über `registerExportSource` (transfer) eine
  Quelle in `server/services/data-export.ts` an: `subject()` für die Datenauskunft (alles über die
  Person, auch bei abgeschaltetem Modul, nie Passwörter oder Token-Hashes) und `team()` für das
  Team-Paket (nur, was `ctx` lesen darf). **Jede neue Spalte mit Fremdschlüssel auf `user`** gehört in
  `subjectColumns` einer Quelle – sonst schlägt `layers/transfer/tests/unit/coverage.test.ts` fehl.
  Listen exportiert ein Modul mit `exportList` (transfer) und `UiExportDialog`.
- **Löschkonzept (ADR 0022):** Jede Tabelle hat in `module.ts` unter `retention` Zweck und Löschweg
  (`team`, `account`, `parent`, `organization` oder `age` mit `days` und `after`); `age`-Regeln setzt
  der Job `core.retention.purge` um. Danach `pnpm docs:retention`. Dateien eines Teams meldet ein
  Modul über `registerTeamFileSource` (Kern), damit das Löschen eines Teams sie mitnimmt.
- **Personen und Konten (ADR 0023, 0024):** Was beim Entfernen einer Person passiert, bestimmt die
  Regel des Fremdschlüssels auf `user` – `cascade` (gehört der Person) oder `set null` (Autorschaft
  bleibt ohne Namen); andere Regeln sind nicht erlaubt. Tabellen mit Personenbezug brauchen
  `organization_id`, außer den globalen in `IDENTITY_TABLES` (`person-removal.ts`). Das eigene Konto
  ändern Endpunkte unter `/api/account` (nicht die abgeschalteten von Better Auth); Fehlercodes von
  Better Auth übersetzt der Client als `errors.auth_<code>`. Organisationen aller eigenen
  Mitgliedschaften liefert `app_user_organizations()`.
- **Plattformbetrieb (ADR 0024):** Betreiber:innen stehen in `platform_operator`, vergeben nur per
  `pnpm platform:operator`; Handler über `definePlatformHandler` (Anmeldung, Rolle, 2FA). Sie sind
  keine Mitglieder und sehen keine Inhalte: Jede Aktion läuft in `withTenant` genau der betroffenen
  Organisation und protokolliert dort und in `platform_audit_log`.
- **Hintergrundjobs (ADR 0012):** `registerJob({ name, cron?, handler, policy? })` aus
  `core/server/services/jobs.ts` in einem Nitro-Plugin. Jobs tragen nur IDs und öffnen ihre eigene
  Transaktion mit `withTenant`; über alle Organisationen nur via `app_organization_ids()`. Handelt ein
  Job für eine Person (Rechte, KI-Audit), baut er ihren Kontext mit `buildContextForUser`. Was nicht
  doppelt passieren darf, sichert der Job mit einem eindeutigen Schlüssel ab (Vorbild:
  `layers/ip/server/services/reminders.ts`, `layers/crm/server/services/digest-job.ts`); „höchstens ein
  Lauf je Organisation“ über `policy: 'stately'` und `enqueueJob(name, data, { singletonKey })`.
- **Links zu Dateien (N1):** Titel und `https:`-Adresse, Schema `linkCreateSchema`
  (`core/shared/links.ts`), Anzeige und Pflege mit `CoreLinks` (Liste, Dialog, Entfernen). Ein Modul,
  das Links an eigenen Objekten braucht, legt eine Tabelle `<modul>_<objekt>_link` mit
  Fremdschlüssel-Kaskade an (Vorbild `crm_note_link`); Rechte wie das Objekt. Die Plattform ruft
  Links nie ab.
- **Fremde Server** ruft nur der Server ab, nie der Browser – und nur über den abgesicherten Abrufer
  `layers/news/server/services/fetcher.ts` (nur `https:`, keine internen Adressen, Limits; ADR 0019).
- Entscheidungen und Begründungen: `docs/adr/`. Fachbegriffe und Datenmodell: `docs/domain.md`.
  Rechte-Matrix: `docs/permissions.md` (generiert).

## 4. Verzeichnisstruktur

```
app/                    App-Shell (app.vue, error.vue)
layers/<modul>/
  module.ts             Moduldefinition (isomorph! keine Server-Imports)
  nuxt.config.ts        i18n-Registrierung des Layers (de, en)
  package.json          Workspace-Paket @gp/<modul>
  README.md             Zweck, Datenmodell, offene Punkte
  shared/               Reine Logik, Zod-Schemas, DTO-Typen (Client + Server, explizite Imports)
  server/db/schema.ts   Drizzle-Tabellen inkl. RLS-Policy
  server/db/seed.ts     Optional: export async function seed(db, refs)
  server/services/      Fachlogik (explizite Imports, ohne Nitro lauffähig → testbar)
  server/api/           Dünne Handler: validieren → Service aufrufen
  server/utils/         Nitro-Auto-Imports (nur was Nitro braucht)
  app/pages|components|composables/
  i18n/locales/de.json  Alle UI-Texte des Moduls (en.json: dieselben Schlüssel auf Englisch)
  tests/unit|integration/
drizzle/                Migrationen (eine Historie für alle Layer)
scripts/                db-migrate, db-seed, db-reset, backup, …
tests/                  Test-Setup, Helfer, Shims
e2e/                    Playwright + axe (eigenes Workspace-Paket)
docs/                   adr/, sessions/, domain.md, permissions.md
```

Abhängigkeiten zwischen Layern (nur in diese Richtung): `core` ← `ui` ← Fachmodule;
`knowledge` ← `assistant` ← `readiness`; `crm` ← `assistant`; `crm` ← `readiness`; `crm`,
`readiness`, `assistant` ← `ip` (nur die Registry des Erweiterungspunkts und ihre Typen) und `crm`,
`assistant` ← `news` (Kalenderquelle, `runAi`, `registerAiSearchSource`; dazu `questionToOrQuery` aus
`knowledge/shared`); `crm` ← `assistant` gilt auch für
`registerConsultationReasons`. `transfer` ← alle Fachmodule (nur `registerExportSource`, Typen und
`exportList`). `admin` ← `platform` (`insertInvitation`, `deliverInvitation`). Zugriff auf
ein anderes Modul nur über dessen `server/services/*` oder `shared/*`, nie direkt auf dessen Tabellen.

## 5. Neues Modul anlegen (Schritt für Schritt)

1. `layers/<id>/` anlegen mit `package.json` (`@gp/<id>`), `nuxt.config.ts` (i18n-Eintrag wie in
   `layers/core/nuxt.config.ts`) und `README.md`.
2. `module.ts`: `defineModule({ id, nameKey, descriptionKey, status, toggleable, defaultEnabled,
permissions, nav, teamTabs?, dashboard? })`. Rechte heißen `<id>.<entität>.<verb>`; Regeln aus
   `rules.*` (`advisorsAndOwnTeam`, `advisorsOnly`, `adminOnly`, `everyone`, `ownTeamOnly`).
3. `server/db/schema.ts`: Tabellen mit `organizationId` + `tenantIsolation('<tabelle>', t.organizationId)`
   (Helfer in `layers/core/server/db/helpers.ts`). In `schema.ts` **relative Importe** verwenden
   (drizzle-kit löst den Alias `#layers/…` nicht auf). Danach `pnpm db:generate` und `pnpm db:migrate`.
4. `shared/schemas.ts`: Zod-Schemas und DTO-Typen. `server/services/*.ts`: Fachlogik mit
   `(db: Tx, ctx: RequestContext, …)`. `server/api/**`: `defineApiHandler({ module: '<id>', access }, …)`.
5. Seiten unter `app/pages/` mit `definePageMeta({ module: '<id>', access: '<id>.x.read' })`.
   Texte in `i18n/locales/de.json` und `en.json` unter dem Schlüssel `<id>`.
6. Tests: `tests/unit/` für Logik, `tests/integration/` für Rechte und Mandantentrennung, dazu
   mindestens ein Browser-Test in `e2e/tests/` für jede neue Oberfläche (auf `html[data-hydrated]`
   warten, Elemente über Rolle und Beschriftung ansprechen, `expectNoAxeViolations` aufrufen;
   `getByText` ohne `exact: true` findet auch Teilstrings in anderer Schreibung). E-Mails liest ein
   Test über Mailpit (`latestMailTo`, `linkIn`), Codes der Zwei-Faktor-Anmeldung erzeugt `totp()`
   (beides in `e2e/tests/helpers.ts`).
   Integrationstests teilen eine Seed-Datenbank (einmal je Lauf zurückgesetzt, Reihenfolge der Dateien
   wechselt): Was ein Test anlegt oder ändert, stellt er in `afterAll` wieder her; Zustände, von denen
   er abhängt (z. B. das Opt-in eines Teams), setzt er in `beforeAll` selbst.
7. `retention` je Tabelle in `module.ts` und eine Exportquelle (`server/services/data-export.ts`,
   Plugin in `server/plugins/`) für Personen- und Teamdaten ergänzen.
8. `pnpm docs:permissions` und `pnpm docs:retention` ausführen, `BACKLOG.md` und `docs/domain.md`
   ergänzen.

Der Kern (`layers/core`, `layers/ui`) wird dafür **nicht** angefasst.

## 6. Konventionen

**Sprache:** UI Deutsch und Englisch, Sprache je Person (ADR 0028); Deutsch ist die Referenz,
gendergerecht mit Doppelpunkt („Gründer:innen“). Die Plattform **duzt**
alle Rollen, auch in E-Mails und KI-Prompts – kleingeschrieben („du“, „dein“), Einzahl, E-Mails mit
„Hallo {name},“ (ADR 0025). Code,
Bezeichner und Code-Kommentare Englisch. Doku Deutsch. URL-Pfade sind UI → Deutsch, kebab-case, ohne
Umlaute (`/aufgaben`, `/wissen`).

**Benennung:** Tabellen `snake_case` Singular mit Modulpräfix (`readiness_round`, `crm_note`); Kern-
Tabellen ohne Präfix. Komponenten `PascalCase`; Basiskomponenten `Ui*`. Global auflösbare Komponenten
(Team-Tabs, Widgets) enden auf `.global.vue`. i18n-Schlüssel `<modul>.<bereich>.<name>`.

**API-Design:** REST-artig unter `/api/<modul>/…`, JSON, Datei pro Methode (`index.get.ts`,
`[id].patch.ts`). Handler sind dünn. Eingaben immer mit Zod validieren (`parseBody`, `parseQuery`,
`uuidParam`). Listen serverseitig paginieren/filtern/sortieren; keine N+1-Abfragen (Joins oder
`inArray`). Zeitstempel als ISO-Strings, Kalendertage als `YYYY-MM-DD` – rechnen mit
`layers/core/shared/time.ts` (`todayKey`, `addDays`, `addMonthsToDay`, Zeitzone Europe/Berlin).
Endpunkte ohne Sitzung (Einladungslink, Kalender-Abo) über `definePublicHandler({ rateKey, limit })`;
Tokens nur als SHA-256-Hash speichern, jeder Fehlschlag antwortet gleich (404).

**Rechteprüfung (Pflicht in jedem Handler/Service):**

- `defineApiHandler({ module, access })` prüft Anmeldung, Modul-Flag und Grundberechtigung und öffnet
  eine Transaktion mit Org-Kontext (`db`).
- Für konkrete Datensätze zusätzlich `ctx.authorize('<aktion>', { teamId })`. Team-/Self-Rechte ohne
  Ressource werden abgelehnt (fail closed).
- Listen: `ctx.teamScope('<aktion>')` + `teamCondition(scope, tabelle.teamId)`.
- IDs aus Nutzereingaben **erst unter RLS laden**, dann verwenden (Fremdschlüssel-Prüfungen umgehen RLS).
- Fremde Organisation → 404 (Existenz nicht verraten), fremdes Team derselben Organisation → 403.
- **`membership` immer mit Organisationsfilter abfragen:** RLS lässt jede Person ihre eigenen
  Mitgliedschaften in allen Organisationen lesen (nötig für die Kontextauflösung).
- Listen brauchen eine **stabile Sortierung** (letztes Kriterium: `id`), sonst springen Einträge nach
  einer Bearbeitung.
- UI nutzt dieselbe Policy über `usePermissions()`; Ausblenden im UI ersetzt nie die Serverprüfung.

**WebSockets:** Rechte beim Upgrade prüfen – Kontext über `resolveContextFromHeaders(headers)` (Kern),
dann den Datensatz unter RLS laden wie in jedem Handler. Fremde `Origin` mit 403 abweisen; übrige
Ablehnungen nach dem Upgrade als Close-Code 4401/4403/4404 senden (Browser sehen den HTTP-Status nicht).
Jede eingehende Änderung serverseitig prüfen, bevor sie andere erreicht; Rechte periodisch neu prüfen.
Speichern in eigener kurzer Transaktion mit Org-Kontext, nie innerhalb einer Nachricht blockierend.

**Fehlerbehandlung:** Services werfen `DomainError(code, status)` (`notFound()`, `conflict()`,
`invalid()`) oder `ForbiddenError`; der Handler-Wrapper übersetzt nach HTTP. `code` ist stabil und
wird im Client über `errors.<code>` übersetzt (`useApiError()`). Keine Nutzertexte im Servercode.
Logs strukturiert über `logger` – nur IDs und Codes, **keine personenbezogenen Daten** (auch keine
E-Mail-Adressen).

**i18n (ADR 0028):** Kein fest verdrahteter UI-Text in Komponenten; alles über `$t()`/`useI18n()`.
Jeder Text steht in `de.json` **und** `en.json` des Layers (britisches Englisch, „you“, Glossar
„Englische Begriffe“ in `docs/domain.md`); `pnpm i18n:check` vergleicht Schlüssel, Platzhalter und
Pluralformen. Datums- und Zahlenformate über `useFormat()` (eigene `Intl`-Formate mit
`useFormat().tag()`, nie fest `de-DE`). Inhalte der Organisationen werden nie übersetzt. Bezeichnungen für Protokoll-Aktionen liegen unter
`audit.actions.<code>`; ein Layer darf Schlüssel eines anderen ergänzen, wenn dieser sie als
Erweiterungspunkt vorsieht (z. B. Gründe von Gesprächsanfragen). In Texten sind `@`, `{`, `}` und `|`
Sonderzeichen von vue-i18n. Texte außerhalb des Browsers (E-Mails, iCal, Exporte) liest der Server
aus beiden Sprachdateien des Layers (`localized({ de, en })` aus `layers/core/shared/locale.ts`) in
der Sprache der Empfänger:in (`ctx.locale`; in Jobs `buildContextForUser` oder `resolveLocale`) und
füllt Platzhalter mit `fill()` aus `layers/core/shared/text.ts` (Vorbild
`layers/crm/server/services/digest-mail.ts`).

**Validierung (Zod 4):** Für Teilmengen mit festen Schlüsseln `z.partialRecord(z.enum(…), …)` verwenden –
`z.record` mit Enum-Schlüsseln verlangt **alle** Schlüssel.

**Barrierefreiheit (WCAG 2.2 AA / BITV):** KERN-UX-Komponenten bzw. `Ui*` verwenden; jedes Formularfeld
hat ein Label; Fehler stehen am Feld (`aria-describedby`); alles ist per Tastatur bedienbar, Drag &
Drop hat immer eine Alternative ohne Ziehen (SC 2.5.7; Kanban immer über `UiKanban`); Information nie nur über Farbe; Statusmeldungen
über `useToast()` (Live-Region); Überschriftenhierarchie pro Seite mit genau einem `h1`
(`UiPageHeader`). Leerzustände erklären, was hierher gehört und was der nächste Schritt ist
(`UiEmptyState`). Kein `role`, das die Semantik von Listen oder Tabellen überschreibt (Live-Region als
eigenes Element darum legen). Mehrere Schaltflächen je Zeile gehören in eine eigene umbrechende Zeile.
Diagramme: nie Farbe allein (Linienart, Markerform), immer mit Legende und Tabellenansicht.
Zusatzkontext in Schaltflächen per `aria-label`, das mit dem sichtbaren Text beginnt (SC 2.5.3); bei
Kontrollkästchen je Zeile `UiCheckbox` mit `sr-suffix` („Erledigt: <Titel>“). (KERN macht Schaltflächen
mit `.kern-sr-only`-Text quadratisch; `app.css` hebt das für alle außer `iconOnly` auf.)

**Layout:** Breite Inhalte (Tabellen) immer in `.ui-table-wrap` oder einem eigenen Scrollrahmen mit
`position: relative` – sonst verbreitern unsichtbare Screenreader-Texte die ganze Seite. Eigene Flex-
oder Grid-Container mit Tabellen darin brauchen `min-width: 0` an den Kindern (`.ui-stack`, `.ui-grid`
und Kartenkörper haben das schon). Jede neue Seite in 360 px Breite ansehen.

**Styles:** Nur Design-Tokens (`--kern-*`, `--gp-*`). **Keine Inline-Styles**: kein `:style`, kein
`v-show` auf serverseitig gerenderten Elementen (CSP `style-src 'self'`). Dynamik über Klassen,
Attribute oder SVG-Attribute.

## 7. Sicherheit und Datenschutz (nicht verhandelbar)

- **Keine CDNs, keine externen Browser-Requests.** Fonts, Icons, CSS, JS kommen aus npm und werden
  selbst ausgeliefert. Die CSP (`default-src 'self'`) setzt `layers/core/server/middleware/00.security.ts`.
- **Niemals Daten an einen KI-Provider ohne Policy-Check.** Jeder KI-Aufruf läuft über `runAi` im
  Layer `assistant` (Datenklassen-Matrix, Team-Opt-in, Audit-Log) und im Namen eines konkreten Nutzers.
  Neue Daten bekommen eine Datenklasse; Teamdaten sind Opt-in (für das Beratungsteam nur bei externen
  Modellen, ADR 0018). Modellaufrufe nie innerhalb einer Datenbank-Transaktion.
- **Mandantentrennung:** `organization_id` + RLS in jeder fachlichen Tabelle; Tenant-Daten nur innerhalb
  von `withTenant`. `pnpm db:migrate` bricht ab, wenn eine Tabelle mit `organization_id` kein RLS hat.
- **Secrets nur über ENV** (`layers/core/server/env.ts` ist die einzige Stelle, die `process.env` liest).
  Nichts davon in die Datenbank, ins Repo oder in Logs.
- **Sicherheitsrelevante Aktionen** (Rollen, Einladungen, Branding, KI-Einstellungen) schreiben einen
  Eintrag über `writeAudit()`.
- **Nutzer-HTML wird nie gerendert.** Markdown über `UiMarkdown` (Parser mit `html: false`).
- **Uploads:** Rechte prüfen, bevor der Body gelesen wird; Größe begrenzen; Typ am Inhalt erkennen
  (nicht an Endung oder Browser-Angabe); Download immer als `attachment` mit `nosniff`.
- **E-Mails** nennen keine vertraulichen Inhalte (z. B. keine Bezeichnung eines Schutzrechts) und
  verlinken stattdessen auf die Plattform.
- Datensparsamkeit: nur erheben, was die Beratung braucht; Lösch- und Auskunftswege mitdenken.

## 8. Befehle

| Zweck                                         | Befehl                                 |
| --------------------------------------------- | -------------------------------------- |
| Infrastruktur starten (Postgres, S3, Mailpit) | `pnpm services:up`                     |
| Alles für die Demo vorbereiten                | `pnpm demo:setup`                      |
| Entwicklung                                   | `pnpm dev` → http://localhost:3400     |
| Migration erzeugen / anwenden                 | `pnpm db:generate` / `pnpm db:migrate` |
| Demo-Daten / kompletter Reset                 | `pnpm db:seed` / `pnpm db:reset`       |
| Typen, Lint, Format, i18n, Unit-Tests         | `pnpm check`                           |
| Nur Übersetzungsschlüssel prüfen              | `pnpm i18n:check` (`--unused`)         |
| Integrationstests (echtes Postgres)           | `pnpm test:integration`                |
| E2E inkl. axe                                 | `pnpm test:e2e`                        |
| Rechte-Matrix neu erzeugen                    | `pnpm docs:permissions`                |
| Löschkonzept neu erzeugen                     | `pnpm docs:retention`                  |
| Backup / Restore (`docs/betrieb.md`)          | `pnpm backup` / `pnpm restore <datei>` |
| Plattformbetrieb vergeben (`docs/betrieb.md`) | `pnpm platform:operator add <email>`   |

Node 24 LTS verwenden (`nvm use`). Ports und Zugangsdaten stehen in `.env` (Vorlage `.env.example`).
`pnpm test:e2e` baut die Anwendung, legt eine eigene Datenbank (`…_e2e`) an und startet den
Produktions-Build auf Port 3410; der Dev-Server muss dafür gestoppt sein (gemeinsames `.nuxt`).
Nach neuen Layern oder Änderungen an `module.ts` den Dev-Server neu starten. Hintergrundjobs laufen im
Dev-Server und im Produktions-Build mit; `JOBS_ENABLED=false` schaltet sie ab.

## 9. Definition of Done

- [ ] Akzeptanzkriterien der Story erfüllt, im Browser durchgeklickt (alle betroffenen Rollen).
- [ ] `pnpm check`, `pnpm test:integration` und `pnpm test:e2e` grün; neue Logik hat Unit-Tests, neue
      Rechte/Tabellen haben einen Integrationstest (Mandant + Rolle), neue Oberflächen einen Browser-Test.
- [ ] Rechteprüfung serverseitig vorhanden; RLS-Policy für neue Tabellen; `docs/permissions.md` aktuell.
- [ ] Neue Tabellen haben eine Löschregel (`docs/retention.md` aktuell), neue Personenbezüge eine
      Exportquelle.
- [ ] UI-Texte in `de.json` und `en.json`, Leerzustände vorhanden, Tastaturbedienung geprüft, axe ohne Verstöße.
- [ ] Keine neuen externen Requests, keine Inline-Styles, keine Secrets im Code.
- [ ] `BACKLOG.md`, `CHANGELOG.md`, Session-Protokoll und ggf. ADR/`docs/domain.md` aktualisiert.
