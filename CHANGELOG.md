# Changelog

Alle nennenswerten Änderungen an diesem Projekt. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
Versionierung nach [SemVer](https://semver.org/lang/de/).

## [Unreleased]

### Hinzugefügt

- **Spickzettel des Beratungsteams** (D9): Unter Wissen › Spickzettel stehen kurze Fragen und
  Antworten, die in der Beratung immer wieder auftauchen – nach Kategorien gruppiert, aufklappbar
  und durchsuchbar (Treffer sind gleich aufgeklappt); Admins und Berater:innen ergänzen sie in einem
  kompakten Dialog. Einträge sind Artikel vom neuen Typ „Frage und Antwort“ und damit auch über die
  Suche der Wissensdatenbank und den KI-Assistenten auffindbar – immer nur für das Beratungsteam,
  auch beim Import; die Datenbank prüft das zusätzlich. Die Navigation markiert jetzt nur den
  genauesten Eintrag als aktuelle Seite.
- **Links zu Dateien** (N1): An Gründungsteams, Aufgaben und internen Notizen lassen sich Links zu
  Dateien anderswo hinterlegen – etwa das Gesprächsprotokoll oder der gemeinsame Ordner in der
  Nextcloud der Hochschule. Gespeichert werden nur Titel und `https:`-Adresse; die Plattform ruft
  nichts ab, der Link öffnet sich in einem neuen Tab, daneben steht die Adresse des Servers. Rechte
  wie das Objekt: Team-Links pflegt die Beratung (Teamseite → Übersicht), Gründer:innen sehen sie
  auf ihrer Startseite; Links an Aufgaben ergänzen alle, die die Aufgabe bearbeiten dürfen
  (Gründer:innen entfernen nur ihre eigenen); Notiz-Links bleiben intern. Links gehen mit ihrem
  Objekt und stehen im Team-Paket und in der Datenauskunft.
- **Module je Gründungsteam** (M15, ADR 0029): Canvas, Kontakte, Finanzen, Schutzrechte,
  KI-Assistent und News schalten Admins und Berater:innen je Team frei – auf der Teamseite
  (Übersicht → „Module des Teams“) oder unter Admin › Module neben dem Schalter der Organisation,
  dort auch „für alle Teams“. Gründer:innen sehen ein solches Modul nur für Teams, die es haben;
  die Basis (Start, Aufgaben, Kalender, Reifegrad, Wissensdatenbank) sieht jedes Team, das
  Beratungsteam sieht immer alles und bekommt über einem Reiter den Hinweis, wenn das Team ihn nicht
  sieht. Fristen-Erinnerungen gehen ohne Schutzrechte-Modul nur an die Beratung; die KI-Freigabe
  eines Teams ohne Assistent gilt als nicht erteilt, bis er wieder freigeschaltet ist. Jede Änderung
  steht im Protokoll, das jetzt bei Einträgen zu Teams auch den Teamnamen nennt.
  **Beim Update:** Auch bestehende Teams starten mit der Basis. Den bisherigen Zustand stellt
  Admin › Module → „Für alle Teams freischalten“ je Modul wieder her.
- **Englische Oberfläche** (M7, ADR 0028): Jede Person wählt ihre Sprache in der Kopfzeile oder
  unter „Mein Konto“ (Deutsch oder britisches Englisch); ohne eigene Wahl gilt die neue
  **Standardsprache der Organisation** (Admins unter „Erscheinungsbild“, Plattformbetrieb beim
  Anlegen). Vor der Anmeldung zählt die Browsersprache, der Schalter auf der Anmeldeseite bleibt per
  Cookie erhalten. Datum, Zahlen, Beträge und Kalender formatieren sich passend. Einladungen haben
  eine Sprache; E-Mails (Passwort, Einladung, Fristen-Erinnerung, Wochenüberblick), iCal-Abo,
  Datenauskunft, Team-Paket und Listenexporte kommen in der Sprache der Empfänger:in. Der
  KI-Assistent antwortet in der Sprache der Person (auch das Demo-Modell). Inhalte der
  Organisationen werden nicht übersetzt. `pnpm i18n:check` verlangt je Layer eine `en.json` mit
  denselben Schlüsseln, Platzhaltern und Pluralformen wie die `de.json`.
- **Englische Startdaten** (M16): Eine Organisation mit Standardsprache Englisch startet mit
  englischem Readiness-Standardmodell und englischen Betreuungsphasen; Vorschläge fürs nächste Level
  (aus den Kriterien und von der KI) entstehen in der Standardsprache der Organisation.
- **Umzug auf einen anderen Server** (M14, ADR 0027): Unter `/plattform` schalten Betreiber:innen
  den Wartungsmodus ein (nur der Plattformbetrieb ändert noch etwas, Jobs pausieren) und laden eine
  verschlüsselte Komplettsicherung herunter – Datenbank mit allen Konten, Einstellungen und Inhalten
  plus alle Dateien. Auf dem neuen Server spielt `/umzug` sie ein, nur in eine leere Installation und
  mit dem Einmal-Code `MIGRATION_IMPORT_TOKEN`; danach melden sich alle mit ihrem bisherigen Konto
  an. Das App-Image enthält dafür die PostgreSQL-Werkzeuge (Debian trixie, `postgresql-client-17`).
- **Produktionsbetrieb:** `docker-compose.prod.yml` mit Caddy als Reverse Proxy (HTTPS per Let's
  Encrypt), PostgreSQL ohne äußeren Port, Dateien auf dem Host für die Sicherung; Vorlage
  `.env.production.example`; Installationsanleitung in `docs/betrieb.md`.
- **Dokploy:** `docker-compose.dokploy.yml` (Traefik von Dokploy statt Caddy, Daten nur in benannten
  Volumes, nächtliche Dumps per Dokploy-Schedule), Anleitung in `docs/betrieb.md`.
- `TRUST_PROXY`: Hinter dem Proxy zählt für Rate-Limits und Sitzungen die von Caddy gesetzte
  Adresse; ohne Proxy nur die Verbindung – gefälschte `X-Forwarded-For`-Kopfzeilen helfen nicht
  mehr gegen die Sperre nach Fehlversuchen (lokal im Produktionsaufbau geprüft).
- **Förderprogramme im KI-Assistenten** (H16): Der Chat findet übernommene News-Meldungen mit
  laufender Frist, zitiert sie als „Förderhinweis“ mit Frist und verlinkt die Ausschreibung.
  Berater:innen finden alle, Gründer:innen nur die an ihr Team weitergeleiteten. Neuer
  Erweiterungspunkt `registerAiSearchSource` (assistant) für durchsuchbare Quellen anderer Module.
- **Gründer:innen nachträglich einem Team zuordnen** (B11): Auf der Teamseite (Übersicht →
  Mitglieder) fügen Admins und Berater:innen aktive Gründer:innen der Organisation hinzu, ändern
  ihre Rolle im Team oder nehmen sie heraus. Bisher ging das nur über die Einladung – wer schon
  Mitglied war, ließ sich keinem (weiteren) Team zuordnen. Zuordnen und Herausnehmen stehen im
  Protokoll; die Rechte gelten sofort. Die Fehlermeldung „bereits Mitglied“ beim Einladen verweist
  auf die Teamseite.
- **Unterhaltungen mit dem Assistenten teilen** (H18, ADR 0026): Wer eine Unterhaltung führt, teilt
  sie lesend mit dem Team, auf das sie sich bezieht, und/oder dem Beratungsteam – und nimmt die
  Freigabe jederzeit zurück. Geteilt wird die Unterhaltung selbst; spätere Antworten lesen die
  Empfänger:innen mit („Mit dir geteilt“ in der Seitenleiste). Teilen geht nur, wenn jede bisherige
  Antwort allein auf Angaben beruht, die der Kreis ohnehin sehen darf (z. B. nicht mit dem Team,
  wenn eine Antwort interne Notizen der Beratung verwendet hat); solange geteilt ist, lässt der
  Assistent solche Angaben weg und sagt das an der Antwort. Teilen und Widerrufen stehen im
  Protokoll, die Datenauskunft nennt, mit wem geteilt ist. KI-Kontext- und Suchquellen geben dafür
  neu `visibleTo` an.

### Geändert

- **Die Plattform duzt** (M13, ADR 0025): alle Rollen, alle Oberflächentexte, Fehlermeldungen,
  E-Mails („Hallo {name},“), Datenpakete und die Datenauskunft. Die KI-Prompts verlangen die
  Du-Form (`team-advisor` v4, `team-briefing` v2, `news-summary` v2, `readiness-next-level` v2);
  Demo-Modell, Demo-Wissensartikel und Import-Beispiele sind ebenfalls umgestellt.

### Behoben

- Hinweis „tags / Schlagworte – mit Komma oder | getrennt“ beim Import der Wissensdatenbank: Der
  senkrechte Strich teilte den Text in Pluralformen, angezeigt wurde nur der Anfang.
- **Darstellung auf schmalen Bildschirmen** (M12, aus einem automatischen Durchlauf über alle Seiten,
  Rollen und Breiten 360/768/1280 px):
  - Breite Tabellen machten die ganze Seite breiter, statt in ihrem Rahmen zu scrollen. Ursache waren
    unsichtbare Screenreader-Texte und Flex-Elemente, die nicht schrumpfen durften.
  - Scrollende Tabellen sind jetzt per Tastatur erreichbar und nach ihrer Überschrift benannt.
  - Kopfzeile: „Abmelden“ wurde auf Handys abgeschnitten und zeigt dort jetzt nur das Symbol.
  - Zwei Karten untereinander wurden jede so hoch wie die ganze Spalte.
  - Begriffe in Beschreibungslisten brachen mitten im Wort um („Betreuung/sphase“).
  - Schaltflächen mit zusätzlichem Screenreader-Text wurden auf 48 px gequetscht („Reifegrad ansehen“).
  - Hinweise unter Kontrollkästchen waren doppelt eingerückt.
  - Viele Reiter (Teamseite) stehen auf schmalen Bildschirmen in einer waagerecht scrollbaren Zeile
    statt in fünf Zeilen.
- **Datenbank-Passwörter:** Vorlagen und Doku erzeugen Secrets mit `openssl rand -hex 32` – `/`, `+`
  und `=` aus Base64 zerbrachen die Verbindungs-URLs; eine ungültige URL steht nicht mehr samt
  Passwort im Log.
- **Erste Plattformbetreiber:in ohne SMTP:** `pnpm platform:operator add … --create` zeigt das
  Startpasswort einmalig im Terminal; geändert wird es im neuen Abschnitt „Passwort“ unter
  `/plattform` (Betreiber:innen ohne Mitgliedschaft haben kein „Mein Konto“).
- **Anmeldung:** „Kein aktiver Zugang“ nur noch, wenn wirklich keine Mitgliedschaft besteht; andere
  Ablehnungen (z. B. falsche `APP_URL`) zeigen „Anmeldung nicht möglich“.
- **KI-Assistent:** Das Modell erfährt die Rolle der fragenden Person (nie den Namen) und antwortet
  Berater:innen nicht mehr wie einem Gründungsteam (Prompt `team-advisor` Version 3).

## [0.8.0] – 2026-11-29 – Session 8: Userverwaltung

### Hinzugefügt

- **Passwort vergessen** (I4): Link per E-Mail (eine Stunde gültig, Text aus der `de.json`), neues
  Passwort unter `/passwort-neu`; danach enden alle Sitzungen. Gleiche Antwort für bekannte und
  unbekannte Adressen.
- **Mein Konto** (`/konto`, I4): Namen ändern, Passwort ändern (optional andere Geräte abmelden),
  Organisationen der Person, Zwei-Faktor-Anmeldung. Registrierung, E-Mail-Wechsel und Selbstlöschung
  über Better Auth sind abgeschaltet.
- **Zwei-Faktor-Anmeldung** (I5): Authenticator-App (TOTP) mit QR-Code und Schlüssel zum Abtippen,
  zehn Backup-Codes (verschlüsselt gespeichert, als Textdatei speicherbar), „Diesem Gerät 30 Tage
  vertrauen“, Sperre nach falschen Codes. Anmeldeschritt unter `/anmeldung/zweiter-faktor`.
- **Organisation wechseln** (I7): Auswahl in der Kopfzeile und unter „Mein Konto“ für Personen in
  mehreren Organisationen (Demo: Jana Krüger, `jana@verbund.example`).
- **Personen entfernen und Einladungen erneut senden** (I9, ADR 0023): Admins entfernen eine Person
  nach Eingabe des Namens; ihre Daten in der Organisation werden nach den Fremdschlüssel-Regeln
  gelöscht oder anonymisiert, das Konto verschwindet, wenn keine Organisation bleibt. Einladungen
  lassen sich mit neuem Link erneut senden.
- **Plattformbetrieb** (`/plattform`, Layer `platform`, I8, ADR 0024): Betreiber:innen legen
  Organisationen mit Einladung der ersten Administrator:in an, benennen sie um, laden Admins ein und
  löschen Organisationen mit allen Daten und Dateien. Sie sehen nur Anzahlen, keine Inhalte; Zwei-
  Faktor-Anmeldung ist Pflicht; vergeben wird die Rolle nur auf dem Server
  (`pnpm platform:operator`). Plattformprotokoll plus Einträge im Protokoll jeder Organisation.
  Demo: `betrieb@plattform.example`.
- Erweiterungspunkt `registerOrganizationSetup` (Kern) für die Startdaten neuer Organisationen.

### Geändert

- Einladungs- und Passwort-Mails lesen ihre Texte aus der `de.json` (T9 erledigt).
- Fehlercodes von Better Auth werden im Client als `errors.auth_<code>` übersetzt.
- Das Konto-Symbol in der Kopfzeile ist ein Link auf „Mein Konto“.

### Verschoben

- SSO (I6) nach Session 9.

## [0.7.0] – 2026-11-29 – Session 7: Datenexport, Datenauskunft, Löschkonzept, Sicherungen

### Hinzugefügt

- **Datenauskunft nach Art. 15 DSGVO** (`/admin/datenauskunft`, Layer `transfer`, J3): Admins wählen
  eine Person der Organisation (auch deaktivierte), sehen vorab die enthaltenen Bereiche mit Anzahl
  und laden ein ZIP mit Erläuterung (Angaben nach Art. 15 Abs. 1), Excel-Arbeitsmappe, JSON, einer
  CSV je Bereich und der Datenschutzerklärung der Organisation. Enthalten sind die Daten aller
  Module, auch abgeschalteter; ein Hinweis erinnert an die Prüfung auf Rechte Dritter.
- **Datenpaket je Gründungsteam** (`/datenexport`, J4): Gründer:innen laden das Paket ihres Teams,
  das Beratungsteam das jedes Teams – mit genau dem, was die Person lesen darf, dazu die
  Finanzplanung als Excel-Datei.
- **Listenexporte im CRM** (J1): Teamtabelle (alle Treffer von Suche und Filtern), Termine des
  Kalendermonats und Gesprächsanfragen als XLSX, CSV oder JSON über einen gemeinsamen Dialog
  (`UiExportDialog`).
- **Löschkonzept** (M3): Zweck und Löschweg jeder Tabelle in `module.ts`, daraus generiert
  `docs/retention.md` (`pnpm docs:retention`); täglicher Löschjob für Sitzungen, Tokens,
  Einladungen, KI-Gespräche, KI-Protokoll, Protokoll, Versandschutz und Sicherungsläufe.
- **Teams endgültig löschen** (M3, T14): Admins löschen archivierte Teams auf der Teamseite nach
  Eingabe des Namens – mit allen Daten aller Module und den Dateien im Speicher.
- **Sicherungen** (`/admin/backup`, Layer `backup`, K2/K3): `pnpm backup` verschlüsselt mit gpg,
  löscht alte Sicherungen nach `BACKUP_KEEP_DAYS` und protokolliert jeden Lauf; Admins sehen Stand
  und Verlauf mit Warnung bei veralteter oder fehlgeschlagener Sicherung. Betriebsanleitung mit
  systemd-Timer und Wiederherstellung in `docs/betrieb.md`.
- Erweiterungspunkte: `registerExportSource` (transfer), `registerTeamFileSource` (Kern),
  `registerConsultationReasons` (CRM).
- Protokoll: „Datenauskunft erstellt“, „Datenpaket eines Teams heruntergeladen“, „Liste exportiert“,
  „Gründungsteam gelöscht“.
- ADR 0021 (Datenexport und Datenauskunft) und ADR 0022 (Löschkonzept, Sicherungen außerhalb der
  Anwendung).

### Geändert

- ZIP-, XLSX- und CSV-Schreiber liegen im Kern (bisher `finance`); XLSX kennt Datums- und
  Zeitzellen. Downloads laufen einheitlich über `sendDownload`.
- `transfer` und `backup` sind aktiv (bisher Platzhalter) und nicht abschaltbar; das Recht
  `transfer.export.run` heißt jetzt `transfer.team_export.run`, `backup.run.manage` entfällt.
- Exporte nennen die Gründe von Gesprächsanfragen des KI-Assistenten im Klartext.

### Nicht umgesetzt

- Import von CRM-Daten (J2) und Export der ganzen Organisation (zweiter Teil von K3).

## [0.6.0] – 2026-11-29 – Session 6: Preismodell und Finanzplanung

### Hinzugefügt

- **Preise kalkulieren** (`/finanzen/:teamId?ansicht=preise`, Layer `finance`, G1): variable Kosten
  je Einheit, Aufschlag, Marge oder fester Preis, Umsatzsteuer (0, 7, 19 %), Fixkosten und Annahmen;
  das Ergebnis rechnet beim Tippen mit (Netto- und Bruttopreis, Deckungsbeitrag, Marge, Aufschlag,
  Gewinnschwelle in Einheiten) und warnt, wenn der Preis die Kosten nicht deckt.
- **Finanzplanung** (G2): Zeitraum von 36, 48 oder 60 Monaten ab einem Startmonat, Anfangsbestand,
  Positionen für Umsatz, Kosten, Investitionen und Finanzierung – als gleichbleibender Betrag
  (monatlich, vierteljährlich, jährlich, mit Steigerung), einmalige Zahlung, Menge × Preis aus einer
  Kalkulation oder einzeln eingegebene Monatswerte, mit Vorschau der Jahressummen. Kennzahlen
  (Umsatz, Ergebnis, Gewinnschwelle, Kapitalbedarf, tiefster Kontostand, Kontostand am Ende), Warnung
  bei Finanzierungslücke, Jahresübersicht und Monatswerte als Tabellen.
- **Szenarien** (G3): vorsichtig und optimistisch als Abweichung von der Basis (Umsatz in %, Kosten
  in %, Verzögerung des Markteintritts), Liniendiagramm des Kontostands mit Legende, Fadenkreuz,
  Pfeiltasten-Bedienung und Tabellenansicht, Kennzahlen im Vergleich.
- **Export** (G4): Excel-Datei mit Übersicht, Monatswerten je Szenario, Jahressummen, Positionen mit
  ihrer Berechnung und Preisen; CSV-Datei eines Szenarios für deutsche Tabellenprogramme. Ohne neue
  Abhängigkeit, ohne Formeln, mit Schutz vor Formel-Injektion.
- **Reiter „Finanzen“ auf der Teamseite:** Kennzahlen des Basis-Szenarios und kalkulierte Preise für
  das Beratungsteam (nur lesend).
- UI-Layer: **`UiLineChart`** (SVG-Liniendiagramm für bis zu drei Reihen, ADR 0020) und die dritte
  Diagrammfarbe `--gp-series-3`.
- Demo-Daten: SolarSense mit zwei Kalkulationen und vollständiger Planung über 36 Monate, eine
  Kalkulation für HafenLogik (Südhafen).

### Geändert

- Das Modul `finance` ist aktiv (bisher Platzhalter); der Datenmodell-Entwurf wurde durch Regeln statt
  gespeicherter Monatswerte ersetzt (ADR 0020).

## [0.5.0] – 2026-11-29 – Session 5: News, Mini-CRM der Teams, Betreuungsphasen

### Hinzugefügt

- **News und Förderprogramme** (`/news`, Layer `news`, ADR 0019): Das Beratungsteam pflegt Quellen
  (RSS 2.0, RSS 1.0, Atom oder Webseiten ohne Feed); der Server ruft sie dreimal täglich als
  Hintergrundjob ab, schlägt Fristen aus dem Text vor und lässt neue Meldungen über `runAi`
  zusammenfassen. Meldungen werden übernommen oder verworfen, bearbeitet, von Hand erfasst und mit
  einem Hinweis an Teams weitergeleitet. Teams sehen ihre Förderhinweise auf der Startseite und unter
  `/news`, das Beratungsteam im Reiter „Förderhinweise“ der Teamseite; Fristen stehen im Kalender und
  im iCal-Abo. Abruf mit SSRF-Schutz (nur `https:`, keine internen Adressen, Prüfung beim Verbinden und
  nach jeder Weiterleitung, Größen- und Zeitlimit), `NEWS_FETCH_ENABLED`, `NEWS_FETCH_PRIVATE_HOSTS`.
- **Kontakte und Pipeline der Gründungsteams** (`/kontakte`, Layer `leads`, C1–C3): Kontakte mit
  Organisation, Rolle, Art (Kund:in, Partner, Investor:in), E-Mail, Telefon, nächstem Schritt, Notizen
  und Aktivitäten (Telefonat, Treffen, E-Mail, Notiz); Liste mit Suche, Filtern und Sortierung, eigene
  Pipeline je Team als Kanban mit vorgeschlagenen Phasen. Das Beratungsteam liest im Reiter „Kontakte“
  der Teamseite und auf den Seiten des Teams mit, bearbeitet aber nichts.
- **Betreuungsphasen konfigurieren** (`/admin/betreuungsphasen`, B8): anlegen, umbenennen, sortieren,
  leere Phasen entfernen; Teams behalten ihre Phase, jede Änderung steht im Protokoll.
- UI-Layer: **`UiKanban`** (Ziehen, Auswahlfeld je Karte, Tastatur, Ansagen, Zurückrollen, nur lesend)
  und **`UiListEditor`** (geordnete Liste umbenennen und per Schaltflächen umsortieren); Icons
  `arrow-upward`, `arrow-downward`, `call`; `UiInput` mit `type="tel"`.

### Geändert

- **Team-Opt-in nur für externe Modelle** (O4, ADR 0018): Mit einem Modell in der eigenen
  Infrastruktur nutzen Admins und Berater:innen auch nicht freigegebene Bereiche; das KI-Audit-Log
  vermerkt das. Externe Modelle erhalten weiterhin nur Freigegebenes. Für Gründer:innen gilt ihre
  eigene Freigabe immer.
- Das Kanban des Berater-CRM nutzt `UiKanban`; die reinen Kanban-Helfer liegen in `layers/ui/shared/kanban.ts`.
- Der Wochenüberblick bleibt bei allen Admins und Berater:innen (O13 entschieden).

## [0.4.0] – 2026-11-28 – Session 4: KI-Ausbau

### Hinzugefügt

- **Zulässige KI-Anbieter** festgelegt: Claude, Mistral und lokale Modelle (ADR 0015).
- **Semantische Suche** in der Wissensdatenbank (ADR 0016): Vektoren je Abschnitt in pgvector über
  das Demo-Verfahren, ein lokales Modell (z. B. `bge-m3`) oder Mistral; hybride Suche aus Volltext und
  Vektor für den Assistenten, Treffer „über ähnliche Bedeutung“ in der Artikelliste; Indexierung als
  Hintergrundjob je Organisation, Abdeckung und „Jetzt indexieren“ unter „KI-Einstellungen“.
- **Streaming im Assistenten:** Die Antwort erscheint, während sie entsteht, und lässt sich mit
  „Antwort abbrechen“ beenden; abgebrochene und abgelehnte Antworten sind gekennzeichnet, der
  Audit-Eintrag erhält den Status „abgebrochen“.
- **KI-Briefing** auf der Teamseite für das Beratungsteam: Stand des Vorhabens, offene Punkte und
  Vorschläge für das nächste Gespräch aus den freigegebenen Daten des Teams; als interne Notiz
  speicherbar. Neuer Freigabebereich „Beratungsgespräche“ (Notizen, Gesprächsanfragen, Termine).
- **Wochenüberblick** (`/wochenueberblick`) für Admins und Berater:innen: Fortschritt der letzten
  sieben Tage, Teams ohne Aktivität seit drei Wochen, offene Gesprächsanfragen, Termine und Fristen der
  nächsten 14 Tage; montags als E-Mail (nur Zahlen und Link), abbestellbar.
- **Pseudonymisierung** vor externen KI-Aufrufen (ADR 0017): Namen der Personen der Organisation,
  E-Mail-Adressen und Telefonnummern gehen als Platzhalter an Claude oder Mistral, die Antwort wird
  lokal zurückübersetzt – auch beim Streaming. Standard an, unter „KI-Einstellungen“ abschaltbar,
  im KI-Audit-Log vermerkt.
- Erweiterungspunkte `registerKnowledgeEmbedder` (knowledge) und `registerDigestSource` (crm); Reifegrad
  und Schutzrechte melden ihren Fortschritt an den Wochenüberblick.
- Kern: Job-Policy `stately`, `enqueueJob` mit `singletonKey`/`startAfter`, `jobsRunning()`,
  `buildContextForUser` für Jobs im Namen einer Person, `fill()` in `shared/text.ts`.
- `runAi` mit `onText`, `signal` und `requires`; `sendAiStream` für Server-Sent Events.

### Geändert

- Die Kontextquellen für Aufgaben und CRM liegen in `layers/assistant/server/services/builtin-sources.ts`.
- Die Rechte-Matrix nennt für jeden Freigabebereich Bezeichnung und Datenklassen.
- Die Demo-Daten geben für SolarSense die Bereiche Reifegrad, Aufgaben und Beratungsgespräche frei.

## [0.3.0] – 2026-11-28 – Session 3: Schutzrechte

### Hinzugefügt

- **Gewerbliche Schutzrechte** (Layer `ip`, jetzt aktiv): Patente, Gebrauchsmuster, Marken und
  Designs je Team mit Status, Anmelder:in, Amt, Aktenzeichen, Daten, Kosten, Notizen und Notizen zur
  Handlungsfreiheit (FTO); Übersicht mit Filtern für das Beratungsteam, Seite je Team, Team-Reiter und
  Start-Widget.
- **Fristen** mit Erinnerungsstufen, erledigt markieren und **typischen Fristen** aus Anmelde- bzw.
  Prioritätstag zum Übernehmen; tägliche **Erinnerungsmail** an Team und zuständige Beratung, jede
  Stufe genau einmal.
- **Dokumente** je Schutzrecht (bis 20 MB, Typ am Inhalt geprüft, Download immer als Anhang).
- **Kalender:** Fristen anderer Module erscheinen in der Monatsansicht und in einer eigenen Liste
  (`registerCalendarSource`).
- **Kalender-Abo (iCal):** persönlicher geheimer Link für Outlook, Thunderbird oder Smartphone;
  erneuern und löschen, protokolliert (ADR 0014).
- **Reifegrad:** Hinweise anderer Module neben einer Dimension (`registerDimensionHintSource`), zuerst
  der Schutzrechtsstand bei „IP“.
- **KI-Assistent:** Freigabebereich „Schutzrechte“ mit Datenklasse `ip_confidential`.
- **Hintergrundjobs** mit pg-boss (ADR 0012): Schema per `pnpm db:migrate`, `registerJob()` im Kern,
  Schalter `JOBS_ENABLED`.
- Kern: `recordAudit` und `definePublicHandler` (aus `admin` verschoben), Kalendertage in
  `shared/time.ts`; UI: `UiInput` mit `readonly`, `UiCheckbox` mit `srSuffix`, `useFormat().currency`
  und `fileSize`.
- ADR 0013 (Erweiterungspunkte zwischen Modulen) und ADR 0014 (Kalender-Abo mit geheimem Link).

### Geändert

- Das Log `mail.skipped` enthält keine E-Mail-Adresse mehr.
- Die Seite `/schutzrechte` (vorher Platzhalter) ist die Übersicht des Moduls.

## [0.2.0] – 2026-11-28 – Session 2: Business Model Canvas

### Hinzugefügt

- **Business Model Canvas** (Layer `canvas`, jetzt aktiv): Canvas je Team mit neun Feldern und
  Notizzetteln, klassisches Raster und einspaltige Ansicht in Lesereihenfolge; Notizen per Maus
  verschieben oder ohne Ziehen über den Bearbeiten-Dialog (Feld und Position); Übersicht für das
  Beratungsteam und Reiter auf der Teamseite.
- **Versionen:** benannte Schnappschüsse, Vergleich zweier Fassungen (neu, entfernt, geändert,
  verschoben), Wiederherstellen mit automatischer Sicherung des vorherigen Stands.
- **Kommentare** des Beratungsteams je Feld; beide Seiten markieren als erledigt.
- **Echtzeit:** gleichzeitiges Arbeiten über einen eigenen WebSocket mit Yjs – Rechteprüfung beim
  Verbinden und alle 60 Sekunden, serverseitige Prüfung jeder Änderung, Anwesenheit, Verbindungsstatus,
  Wiederverbinden mit Abgleich, HTTP als Rückfallebene (ADR 0007).
- **`pnpm i18n:check`** (Teil von `pnpm check`): prüft Übersetzungsschlüssel, Fehlercodes, doppelte
  Schlüssel und die Syntax der Texte.
- **Browser-Tests** für alle bisher ungeprüften Oberflächen: Team- und Termin-Dialog, Kanban per Maus,
  Artikel-Formular und Import, Logo, Modul-Schalter, Reifegrad-Modell, KI-Einstellungen, dazu Canvas
  mit zwei Personen gleichzeitig.
- Kern: `resolveContextFromHeaders` für Anfragen außerhalb von H3 (WebSocket-Handshake).

### Geändert

- Die Seitennavigation bleibt auf breiten Bildschirmen unter der Kopfzeile stehen und scrollt
  eigenständig (vorher rutschten Links unter die Kopfzeile – zu kleine Klickziele).
- `pnpm docs:permissions` formatiert die erzeugte Rechte-Matrix gleich mit.

### Behoben

- Die Wissenssuche lief nicht, solange ein Filter auf „Alle …“ stand (Filter waren als Pflichtfeld
  markiert). Die Filter der Team-Tabelle wurden aus demselben Grund als „erforderlich“ angesagt.

## [0.1.0] – 2026-11-28 – Session 1: Fundament und Prototyp

### Hinzugefügt

- **Fundament:** pnpm-Workspace, Nuxt 4 mit einem Layer je Modul, Modul-Registry (Navigation, Rechte,
  Team-Reiter, Start-Widgets, Feature-Flags), Docker Compose (PostgreSQL mit pgvector, SeaweedFS, Mailpit).
- **Mandantentrennung:** `organization_id` und Row-Level-Security-Policy in jeder fachlichen Tabelle,
  unprivilegierte Laufzeit-Rolle, Org-Kontext pro Transaktion.
- **Anmeldung und Rechte:** Better Auth (E-Mail/Passwort, Sitzungen), eine deklarative Policy-Schicht für
  UI, API und KI-Assistent, generierte Rechte-Matrix.
- **Reifegrad (IRL):** Modell 6 × 9 je Organisation mit Admin-Maske, Bewertungsrunden, geführte Selbst-
  und Fremdbewertung, Vergleich (Radar, Dimension für Dimension, Tabelle), Verlauf, Vorschläge fürs
  nächste Level (regelbasiert und KI mit Quellen), Freigabe und Zuweisung als Aufgabe oder Meilenstein.
- **CRM Beratungsteam:** Gründungsteams als Tabelle (serverseitig sortiert, gefiltert, paginiert) und
  Kanban (Drag & Drop mit Alternative ohne Ziehen), Teamseite mit Reitern, Notizen, Termine, Kalender,
  Gesprächsanfragen.
- **Wissensdatenbank:** Artikel, Kategorien, Schlagwörter, deutsche Volltextsuche, Verknüpfung mit
  Reifegrad-Stufen, Import (JSON/CSV) mit Vorschau.
- **KI-Assistent:** Provider-Abstraktion (Demo-Modell, lokale OpenAI-kompatible Modelle, Mistral API,
  Claude API), Datenklassen-Matrix je Organisation und Modell, Opt-in je Team, Audit-Log je Anfrage,
  Chat mit Quellenangabe, regelbasierte Eskalation mit Gesprächsanfrage im CRM.
- **Administration:** Mitglieder und Rollen, Einladungen per E-Mail, Erscheinungsbild (Logo, Primärfarbe
  mit Kontrastprüfung, Impressum, Datenschutz), Modul-Schalter, Protokoll.
- **Platzhalter-Module** mit Datenmodell-Entwurf, Rechten, Navigation und Leerzustand: Schutzrechte,
  Business Model Canvas, Kontakte, Finanzen, News, Backup, Import/Export.
- **Sicherheit:** Content Security Policy ohne Inline-Skripte und -Styles (Nonce), CSRF-Prüfung,
  Rate-Limits für Anmeldung und KI, Audit-Protokoll, strukturierte Logs.
- **Tests:** 127 Unit-Tests, 107 Integrationstests gegen echtes PostgreSQL, 11 End-to-End-Tests gegen den
  Produktions-Build mit axe-Prüfungen und Kontrolle auf Fremd-Requests.
- **Betrieb:** Dockerfile, Healthcheck, Backup- und Restore-Skripte.
- **Dokumentation:** `AGENTS.md`, `BACKLOG.md`, zwölf ADRs, Domänenmodell, Rechte-Matrix, Session-Protokoll.
