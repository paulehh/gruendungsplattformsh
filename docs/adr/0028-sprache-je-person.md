# ADR 0028: Sprache je Person – Deutsch als Referenz, Inhalte unübersetzt

- **Status:** angenommen
- **Datum:** 2026-12-14 (Session 9)

## Kontext

Im zweiten Feedback (Dezember 2026) kam eine englische Oberfläche mit hoher Priorität dazu (M7):
Gründungsteams an Hochschulen sind international, Beratung und Verwaltung arbeiten meist auf Deutsch.
Bis dahin gab es je Layer nur `de.json`, Server-Texte (E-Mails, Kalender, Exporte) lasen sie direkt,
und Formate waren fest auf `de-DE` gestellt. Zu entscheiden war, wer die Sprache bestimmt, was
übersetzt wird und wie fehlende Übersetzungen auffallen.

## Entscheidung

- **Sprache je Person:** `user.locale` (global, gilt in allen Organisationen) – gesetzt über den
  Schalter in der Kopfzeile oder unter „Mein Konto“. Ohne eigene Wahl gilt die **Standardsprache der
  Organisation** (`organization.default_locale`, Admins unter „Erscheinungsbild“, der Plattformbetrieb
  beim Anlegen). Vor der Anmeldung entscheidet das Cookie `gp_locale` (gesetzt beim Umschalten),
  sonst die Browsersprache (`Accept-Language`), sonst Deutsch. Das Plugin `core/app/plugins/locale.ts`
  legt die Sprache beim Server-Rendering fest und gibt sie über den Payload an den Browser weiter.
- **Einladungen** tragen eine Sprache (`invitation.locale`, Vorauswahl: Standardsprache). Die E-Mail
  geht in dieser Sprache raus; ein neues Konto übernimmt sie, wenn sie von der Standardsprache abweicht.
- **Deutsch ist die Referenz:** Jeder Text entsteht zuerst in der `de.json` eines Layers;
  `pnpm i18n:check` verlangt je Layer eine `en.json` mit denselben Schlüsseln, Platzhaltern und
  Pluralformen. Die Prüfung der Schlüssel im Code läuft weiter gegen Deutsch.
- **Englisch heißt britisches Englisch** (`en-GB`): Tag-Monat-Reihenfolge und 24-Stunden-Zeit liegen
  näher an den deutschen Gewohnheiten als `en-US`; Schreibweise wie in EU-Programmen
  („organisation“, „programme“). Gendern entfällt, die Anrede ist „you“.
- **Texte außerhalb des Browsers** folgen der Empfänger:in: Server-Code lädt beide Sprachdateien
  über `localized({ de, en })` und wählt mit `ctx.locale` – E-Mails (Passwort, Einladung,
  Fristen-Erinnerung, Wochenüberblick), iCal-Feed, Datenauskunft, Team-Paket und Listenexporte.
  Jobs ermitteln die Sprache je Empfänger:in (`buildContextForUser` bzw. `resolveLocale`).
- **Inhalte bleiben unübersetzt:** Was Organisationen und Teams eingeben – Teamnamen, Notizen,
  Readiness-Modell, Wissensartikel, Betreuungsphasen – erscheint in der Sprache, in der es
  geschrieben wurde. Es gibt keine maschinelle Übersetzung.
- **KI:** Prompts und Kontext bleiben deutsch. `runAi` hängt bei Englisch einen Hinweis an den
  System-Prompt an („Answer in British English …“); Standard ist die Sprache der Person, für die der
  Aufruf läuft. Was die ganze Organisation sieht (Zusammenfassungen von Förder-News, Vorschläge fürs
  nächste Level), entsteht in der Standardsprache. Das Demo-Modell antwortet in beiden Sprachen.
- **Startdaten:** Eine neue Organisation bekommt Betreuungsphasen und Readiness-Standardmodell in
  ihrer Standardsprache beim Anlegen (M16); regelbasierte Vorschläge beschreibt der Server in der
  Standardsprache. Wechselt die Standardsprache später, bleiben diese Inhalte, wie sie sind.

## Konsequenzen

- Jeder neue Text braucht zwei Einträge; `pnpm check` schlägt sonst fehl. Agents übersetzen beim
  Anlegen gleich mit, nach dem Glossar „Englische Begriffe“ in `docs/domain.md`.
- Eine dritte Sprache heißt: Code in `LOCALES`, eine Datei je Layer, Spalten-Prüfungen
  (`CHECK … in (…)`) per Migration erweitern.
- Das Readiness-Standardmodell gibt es zweimal (`default-model.ts`, `default-model-en.ts`); ein
  Unit-Test hält Schlüssel, Stufen und Kriterienzahl gleich. Änderungen am Modell gehören in beide.
- Die Entwickler- und Betriebsdoku (`docs/`, READMEs, ADRs) bleibt deutsch; `docs/permissions.md`
  und `docs/retention.md` werden weiter aus den deutschen Texten erzeugt.
