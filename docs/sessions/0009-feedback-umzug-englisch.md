# Session 9 – Feedback, Serverumzug, englische Oberfläche, Module je Team, Dateilinks, Spickzettel

- **Datum:** 2026-11-29 bis 2026-12-15 (mehrere Arbeitsblöcke, Zwischenstand)
- **Ziel:** Produktionsbetrieb aufsetzen, erstes Feedback aus dem Testbetrieb umsetzen (Darstellung,
  Duzen, geteilte Unterhaltungen, Teamzuordnung), Umzug auf einen anderen Server (M14), die
  englische Oberfläche (M7) und Module je Gründungsteam (M15). Noch offen aus dem Feedback:
  Erstanfrage (B12), Spickzettel (D9), Dateilinks (N1).

## Erledigt

- **Produktionsbetrieb:** `docker-compose.prod.yml` mit Caddy, `docker-compose.dokploy.yml`,
  `TRUST_PROXY`, Hex-Secrets für Datenbank-URLs, Startpasswort der ersten Betreiber:in ohne SMTP
  (Details in `CHANGELOG.md` und `docs/betrieb.md`).
- **H16 – Förderprogramme im Assistenten:** Erweiterungspunkt `registerAiSearchSource`; der Chat
  zitiert laufende Förderhinweise.
- **B11 – Gründer:innen nachträglich einem Team zuordnen** (Teamseite → Mitglieder).
- **M12 – Darstellung auf schmalen Bildschirmen:** Tabellen scrollen in ihrem Rahmen, Kopfzeile,
  Karten, Reiter; Konventionen dazu in `AGENTS.md` („Layout“).
- **M13 – Die Plattform duzt** (ADR 0025): alle Rollen, E-Mails, Exporte, KI-Prompts.
- **H18 – Unterhaltungen teilen** (ADR 0026): lesend mit Team und/oder Beratungsteam;
  `visibleTo` an KI-Kontext- und Suchquellen.
- **M14 – Umzug auf einen anderen Server** (ADR 0027): Wartungsmodus, verschlüsselte
  Komplettsicherung unter `/plattform`, Einspielen unter `/umzug` mit Einmal-Code. Der Umzug wurde
  inzwischen durchgeführt; laut Rückmeldung funktioniert alles.
- **M7 – Englische Oberfläche** (ADR 0028):
  - `en.json` für alle 15 Layer (britisches Englisch, „you“, Glossar „Englische Begriffe“ in
    `docs/domain.md`). `pnpm i18n:check` vergleicht je Layer Schlüssel, Platzhalter und Pluralformen
    mit der `de.json` und kompiliert jeden Text mit vue-i18n.
  - Sprache je Person (`user.locale`, global), Standardsprache je Organisation
    (`organization.default_locale`), Sprache je Einladung (`invitation.locale`); Migration
    `0019_locale` mit `CHECK`-Bedingungen. Vor der Anmeldung: Cookie `gp_locale`, sonst
    Browsersprache, sonst Deutsch. `ctx.locale` im `RequestContext`, `resolveLocale` und
    `localized({ de, en })` in `layers/core/shared/locale.ts`.
  - Sprachschalter in der Kopfzeile und auf den Anmeldeseiten, Karte „Sprache“ unter „Mein Konto“,
    Standardsprache unter „Erscheinungsbild“ (protokolliert), Sprache beim Einladen und beim Anlegen
    einer Organisation im Plattformbetrieb. `html lang` folgt der Sprache.
  - `useFormat()` formatiert nach der aktuellen Sprache (neu: `tag()`), Finanzformate je Sprache.
  - Server-Texte in der Sprache der Empfänger:in: Passwort- und Einladungsmails, Fristen-Erinnerung,
    Wochenüberblick, iCal-Abo, Gründe von Gesprächsanfragen, Datenauskunft, Team-Paket (auch Ordner-
    und Dateinamen), Listenexporte, Finanzexport.
  - KI: Prompts bleiben deutsch, `runAi` hängt einen Hinweis zur Antwortsprache an (Standard
    `ctx.locale`; News-Zusammenfassungen und Vorschläge in der Standardsprache der Organisation). Das
    Demo-Modell antwortet zweisprachig.
- **M16 – Englische Startdaten:** Englisches Readiness-Standardmodell (`default-model-en.ts`, Unit-
  Test hält die Struktur gleich) und englische Betreuungsphasen für Organisationen, die mit
  Standardsprache Englisch angelegt werden; regelbasierte Vorschläge beschreibt der Server mit dem
  Text `readiness.suggestions.ruleDescription` in der Standardsprache. Setup-Schritt
  `setupDefaultModel` nutzen Plugin und Integrationstest gemeinsam.
- **M15 – Module je Gründungsteam** (ADR 0029, Arbeitsblock 15.12.):
  - `teamToggleable` in `module.ts` für Canvas, Kontakte, Finanzen, Schutzrechte, KI-Assistent und
    News; Tabelle `team_module` (Migration `0020_team_module`, Zeile = freigeschaltet), Recht
    `core.teamModule.manage` für Admins und Berater:innen.
  - Durchsetzung in der Policy: `Actor.moduleTeamIds` engt Team-Rechte eines solchen Moduls für
    Gründer:innen auf die Teams ein, die es haben; ohne ein solches Team fehlt das Modul in
    `enabledModules`. Handler, Seiten, Navigation, Reiter, Widgets, WebSocket, Exporte und
    KI-Kontextquellen folgen ohne Änderung in den Modulen. `teamsWithModule` (Kontext und
    `usePermissions`) für Seiten mit eigenen Teams.
  - Direkte Prüfungen über `teamIdsWithModule`: Fristen-Erinnerungen an Mitglieder nur mit
    Schutzrechte-Modul; KI-Freigabe eines Teams ohne Assistent gilt als nicht erteilt (`runAi`,
    Briefing, Übersichten); Chat und geteilte Unterhaltungen für Gründer:innen nur zu Teams mit
    Assistent.
  - Oberfläche: Karte „Module des Teams“ in der Übersicht der Teamseite, Hinweis über Reitern, die
    das Team nicht sieht, unter Admin › Module je Modul die Teams mit „Für alle Teams
    freischalten/ausschalten“. Protokoll nennt jetzt Team und Modul.
  - Demo-Daten: alle Beispielteams mit allen Zusatzmodulen, außer AquaSense (zeigt die Basis).
- **N1 – Links zu Dateien** (Arbeitsblock 15.12.):
  - Tabellen `link` (an genau einem Team oder einer Aufgabe) und `crm_note_link` (an einer Notiz),
    Migration `0021_links`; Fremdschlüssel mit Kaskade, Prüfregel `https://`, RLS.
  - Schema `linkCreateSchema` (`core/shared/links.ts`): nur `https:`, keine Zugangsdaten in der
    Adresse, höchstens 2000 Zeichen; höchstens 50 Links je Objekt.
  - Rechte wie das Objekt, keine neuen Rechte: Team-Links lesen mit `core.team.read`, pflegen mit
    `core.team.manage`; Aufgaben-Links ergänzt, wer die Aufgabe bearbeiten darf (Gründer:innen
    entfernen nur eigene, `removable` im DTO); Notiz-Links nur die Beratung.
  - Oberfläche: `CoreLinks` (Liste mit Server-Adresse, Dialog, Entfernen), Karte „Links zu
    Dateien“ in der Übersicht der Teamseite, Widget auf der Startseite der Gründer:innen, Links in
    der Aufgabenliste und an Notizen. Team-Paket und Datenauskunft enthalten die Links.
- **D9 – Spickzettel des Beratungsteams** (Arbeitsblock 15.12.):
  - Neuer Artikeltyp `faq` in der Wissensdatenbank (Migration `0022_knowledge_faq`): Frage = Titel,
    Antwort = Markdown. Zielgruppe immer `advisors` (`audienceForType` bei Anlegen, Ändern, Import;
    Prüfregel `knowledge_article_faq_advisors`).
  - Seite `/wissen/spickzettel` mit Recht `knowledge.faq.read` (Beratung) und Navigationseintrag:
    nach Kategorien gruppiert, aufklappbar, Suche in Frage und Antwort (Treffer aufgeklappt),
    kompakter Dialog zum Anlegen und Bearbeiten. Der Assistent findet Einträge über die
    vorhandene Suche, nur für das Beratungsteam.
  - Demo-Daten: fünf Fragen in Nordstadt.
- **Doku:** ADR 0025–0029, `AGENTS.md` (Layout, Duzen, i18n, KI-Antwortsprache, Module je Team,
  Links zu Dateien), `docs/domain.md` (Glossar, englische Begriffe, Regeln 31–33, Tabellenzahl
  korrigiert), `docs/betrieb.md`, `BACKLOG.md` (M15, N1, D9 erledigt, neu M17), `CHANGELOG.md`.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 387 Unit-Tests (Session 8: 331) – neu u. a.: Sprachdateien, Sprachauflösung, englisches Standardmodell, Antwortsprache, Policy mit Modulen je Team, Links, Spickzettel |
| `pnpm i18n:check`                                           | grün, 3116 Schlüssel je Sprache                                                                                                                                              |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 347 Tests (Session 8: 287) – neu u. a.: englische Organisation, Antwortsprache, Module je Team, Links (Rechte, Mandanten, Kaskade, Export), Spickzettel                |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 65 Tests in 11,9 min (Session 8: 52) – neu: `language.spec.ts`, `team-modules.spec.ts`, `links.spec.ts`, `faq.spec.ts`; axe                                            |

Durchgeklickt (Playwright gegen den Dev-Server): Gast (Browsersprache, Schalter auf der
Anmeldeseite), eingeladene Gründerin (englische Mail, Annahme, Schalter in der Kopfzeile, Konto),
Admin (Einladung auf Englisch, Standardsprache). M15: Berater (Teamseite AquaSense und MediTrack,
Hinweis im Reiter), Gründerin MediTrack (Navigation ohne Finanzen, `/finanzen` → nicht gefunden),
Admin (Admin › Module in 1280 und 360 px, „für alle Teams“, Protokoll). N1: Berater (Team-Links,
Notiz mit Protokoll-Link, Fehler bei `http://`), Gründerin SolarSense (Widget, Link an einer Aufgabe
anlegen und entfernen, fremden Link nicht entfernbar), 1280 und 360 px. D9: Berater (Spickzettel,
Suche, Anlegen, Löschen, Assistent zitiert einen Eintrag), Gründerin (kein Eintrag, „Kein Zugriff“).

## Entscheidungen

- **M15 (Product Owner, 15.12.):** Auch Berater:innen schalten Module je Team frei (nicht nur
  Admins); Schalter auf der Teamseite und unter Admin › Module; auch bestehende Teams starten mit der
  Basis.
- **N1:** Rechte strikt wie das Objekt – Team-Links pflegt nur die Beratung (Gründer:innen lesen sie
  auf der Startseite); an Aufgaben dürfen Gründer:innen Links ergänzen, auch an Aufgaben der
  Beratung (wie eine Rückmeldung zum Fortschritt), entfernen aber nur eigene. Eigene Tabellen je
  Objekt statt einer allgemeinen Tabelle, damit Fremdschlüssel und Löschen greifen.
- **D9:** Spickzettel als Artikeltyp der Wissensdatenbank statt eigener Tabelle – Suche, Assistent,
  Export und Löschkonzept gelten ohne Zusatzarbeit. Einträge aus dem Dialog sind sofort
  veröffentlicht (nur die Beratung sieht sie ohnehin).
- **ADR 0029:** Durchsetzung über die Policy statt Prüfungen in jedem Modul; eine KI-Freigabe gilt
  nicht, solange das Team den Assistenten nicht sieht (es könnte sie weder prüfen noch widerrufen).
- **ADR 0028:** Sprache je Person mit Standardsprache je Organisation als Rückfall; Deutsch bleibt
  die Referenz; Inhalte der Organisationen werden nie übersetzt; Prompts bleiben deutsch, nur die
  Antwortsprache wechselt; britisches Englisch.
- Inhalte, die die ganze Organisation sieht (News-Zusammenfassungen, Vorschläge fürs nächste Level),
  entstehen in der Standardsprache – nicht in der Sprache der Person, die sie auslöst.
- Startdaten folgen der Standardsprache beim Anlegen; ein späterer Wechsel ändert vorhandene Inhalte
  nicht.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **Sprachwechsel ohne Wirkung:** Mit `strategy: 'no_prefix'` meldet nuxt-i18n jeden Wechsel als
  `initialSetup`; der Hook, der die Anfangssprache setzt, überschrieb so jeden Wechsel. Jetzt ist der
  Zustand `gp:locale` maßgeblich und wird vor jedem `setLocale` gesetzt (Plugin und `useLanguage`).
- **Meldung in alter Sprache:** Nach dem Speichern der Standardsprache erschien die Bestätigung noch
  auf Deutsch – erst umschalten, dann melden.
- **Senkrechter Strich im Import-Hinweis** der Wissensdatenbank teilte den deutschen Text in
  Pluralformen (bestehender Fehler, von der neuen Kompilierprüfung gefunden).
- **Fehlende Root-Sprachdatei** `i18n/locales/en.json` brach `nuxt typecheck`.
- Ordner- und Dateinamen im Team-Paket (`dateien/`, `finanzen/`) waren fest deutsch.
- **D9:** In der Navigation waren „Wissensdatenbank“ und „Spickzettel“ gleichzeitig als aktuelle
  Seite markiert (`/wissen` ist Präfix) – jetzt zählt nur der genaueste Eintrag.
- **N1:** Zod führt die Prüfung auf Zugangsdaten auch nach einer ungültigen Adresse aus und warf
  dabei; die Prüfung fängt das jetzt ab (Unit-Test).
- `docs/domain.md` nannte 58 Tabellen; es waren 61, jetzt 63 (mit `platform_state` als globaler
  Tabelle).
- **M15:** Der Hinweis über einem Reiter aktualisierte sich nach dem Umschalten nicht – Seite und
  Karte luden die Module mit verschiedenen `useFetch`-Schlüsseln. Jetzt teilt `useTeamModules` einen
  festen Schlüssel. Nach dem Ausschalten landen Gründer:innen auf `/finanzen` auf „Seite nicht
  gefunden“ (so gewollt, das Modul ist für sie aus).

## Offen / bekannte Lücken

- **B12** Erstanfrage ohne Konto – wartet auf O17 (Fragen und Ablauf des bisherigen
  MS-Forms-Formulars, Empfänger:innen, Aufbewahrungsfrist).
- Gründer:innen können keine Team-Links anlegen (nur an Aufgaben); bei Bedarf eigenes Recht.
- Die Wissensdatenbank-Demoartikel, Demo-Daten und die generierten Dokus (`docs/permissions.md`,
  `docs/retention.md`) bleiben deutsch.
- Weiterhin offen: I6 (SSO), I10, I11, J2, O9, O16, B5, B7, C4–C6, G5–G8, H15, H17, T15,
  T17, T18; neu M17 (Voreinstellung der Zusatzmodule für neue Teams).
- **Beim Update der Produktion (M15):** Bestehende Teams sehen danach nur die Basis – vorher mit der
  Beratung abstimmen oder je Modul „Für alle Teams freischalten“.

## Arbeitsweise in dieser Session

Nacheinander; Übersetzungen, Export-Umbau und englisches Standardmodell liefen jeweils als ein
einzelner Sub-Agent-Strang nach einem Commit. Ein Commit je Schritt (Prüfung, Texte, Sprache je
Person, Exporte, E-Mails/KI, Korrekturen, Doku, M16). Der Kontext wurde zusammengefasst. Die neue
Browser-Spec lief zuerst gegen den Dev-Server, danach im vollständigen Lauf gegen den
Produktions-Build.

## Nächster Schritt (Empfehlung)

1. **B12** Erstanfrage (öffentliches Formular, ersetzt MS Forms), sobald O17 beantwortet ist;
   danach Session 9 als Version 0.9.0 abschließen.
2. Session 10: **I6 SSO** und Härtung (I10, M1, M2, M4–M6, L4).
