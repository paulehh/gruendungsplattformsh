# Session 4 – KI-Ausbau

- **Datum:** 2026-11-28
- **Ziel:** Epic H (KI-Ausbau): semantische Suche (D5, T5), Streaming (H6), Team-Briefing (H7),
  Wochenüberblick (H8) und Pseudonymisierung (H10); News (H9) nur, wenn Zeit bleibt.
- **Vorgabe zu Beginn:** Zulässig für den Assistenten sind Claude, Mistral und lokale KI (O3).

## Erledigt

- **O3 entschieden** (ADR 0015): nur Claude, Mistral und lokale Modelle (OpenAI-kompatibel, z. B.
  Ollama). Ein weiterer Anbieter braucht ein neues ADR.
- **Kern für Jobs:** Policy `stately` (höchstens ein wartender und ein laufender Job je
  `singletonKey`), `enqueueJob` mit `singletonKey`/`startAfter`, `jobsRunning()`,
  `buildContextForUser` für Jobs, die im Namen einer Person handeln.
- **D5/T5 – semantische Suche** (ADR 0016): Vektoren je Abschnitt in pgvector über Demo-Verfahren
  (Trigramme), lokales Modell (`bge-m3`) oder Mistral; Embedding-Tor `runEmbedding` mit Matrix-Prüfung
  und Audit; Erweiterungspunkt `registerKnowledgeEmbedder`; Indexierung als Job je Organisation;
  hybride Gewichtung für den Assistenten, Treffer „über ähnliche Bedeutung“ in der Artikelliste.
- **H6 – Streaming:** alle Provider streamen (Claude über das SDK mit serverseitigem Fallback,
  OpenAI-kompatible Dienste über SSE, Demo-Modell wortweise). `POST /api/assistant/chat/stream` mit
  Server-Sent Events; „Antwort abbrechen“ oder ein geschlossener Tab beendet den Modellaufruf, die
  Teilantwort wird gespeichert, das Audit sagt „abgebrochen“. Der wachsende Text steht außerhalb der
  Live-Region.
- **H7 – Team-Briefing:** Reiter „KI-Briefing“ auf der Teamseite (nur Beratungsteam): Stand, offene
  Punkte, Vorschläge fürs nächste Gespräch, gestreamt; als interne Notiz speicherbar. Neuer
  Freigabebereich „Beratungsgespräche“ (`advisory`: Notizen und Anfragen als `personal`, Termine als
  `team_internal`). `runAi({ requires })` fragt kein Modell, wenn nach dem Filter keine Teamdaten übrig
  sind. Eigene Kontextquellen des Assistenten in `builtin-sources.ts`.
- **H8 – Wochenüberblick:** Seite `/wochenueberblick` und Job `crm.weekly-digest` (montags 7:00) für
  Admins und Berater:innen: Fortschritt der letzten sieben Tage, Stillstand ab drei Wochen, offene
  Gesprächsanfragen, Termine und Fristen der nächsten 14 Tage. Erweiterungspunkt
  `registerDigestSource` – Reifegrad meldet Bewertungen und Runden, Schutzrechte erfasste Rechte. Die
  Mail nennt nur Zahlen und einen Link; Versand je Person und Woche genau einmal; abbestellbar.
- **H10 – Pseudonymisierung** (ADR 0017): vor externen Modellen (Chat, Briefing, Embeddings) werden
  Namen der Mitglieder, E-Mail-Adressen und Telefonnummern zu Platzhaltern; Rückübersetzung nur im
  Speicher, auch beim Streaming. Standard an, abschaltbar, im KI-Audit-Log vermerkt.
- **T9 (teilweise):** `fill()` liegt im Kern (`layers/core/shared/text.ts`).
- **Doku:** ADR 0015–0017, READMEs von `assistant`, `knowledge`, `crm`, `docs/domain.md`,
  `docs/permissions.md`, `AGENTS.md`, `BACKLOG.md`, `CHANGELOG.md`.

## Nachweise

| Prüfung                                                     | Ergebnis                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (Typen, Lint, Format, i18n, Unit-Tests)        | grün, 214 Unit-Tests (Session 3: 180); i18n-Prüfung: 1553 Schlüssel, 1564 Verwendungen                                                                                                                                                                                                                                      |
| `pnpm test:integration` (echtes PostgreSQL, Laufzeit-Rolle) | grün, 192 Tests (Session 3: 164), zweimal hintereinander – neu u. a. Embedding-Tor und Indexierung, gestreamter Chat mit Abbruch und Ablehnung, Briefing mit Opt-in und Rechten, Wochenüberblick (Inhalt je Person, fremde Organisation, Job einmal je Woche, Wiederholung nach Mailfehler, Abbestellen), Pseudonymisierung |
| `pnpm test:e2e` (Produktions-Build, eigene Datenbank)       | grün, 29 Tests in 5,7 min (Session 3: 24) – neu: semantische Suche mit Indexierung, Antwort im Entstehen und Abbruch, KI-Briefing bis zur gespeicherten Notiz, Wochenüberblick mit Abbestellen, kein Zugang für Gründer:innen, Pseudonymisierung standardmäßig an; 51 axe-Prüfungen                                         |
| Echte Dienste                                               | Über Ollama: Embeddings mit `bge-m3` (Schwelle gemessen: passende Artikel 0,52–0,60, unpassende Fragen höchstens 0,37) und Streaming mit `ministral-3:8b` (80 Textstücke, Token-Zählung über `stream_options`, Abbruch → `ai_cancelled`). Claude nur über den `fetch`-Haken des SDK, Mistral nur mit Test-Providern.        |

Die Oberflächen wurden in dieser Session über die Browser-Tests (Playwright mit axe, Rollen Admin,
Berater:in und Gründer:in) durchgeklickt, nicht zusätzlich von Hand.

## Entscheidungen

- **Nur Claude, Mistral, lokal** (ADR 0015) – Vorgabe der Session.
- **Semantische Suche** (ADR 0016): relative Skalierung je Kanal statt Rangfusion (RRF stellte im
  Test schwache Worttreffer vor den klar besten Vektortreffer); exakte Suche ohne ANN-Index; Schwellen
  je Modell; ohne Vektor stiller Rückfall auf den Volltext.
- **Streaming über `POST` + `fetch`** statt `EventSource` (kann nur `GET` ohne Body; eine Frage
  speichert Daten und gehört hinter die Herkunftsprüfung für ändernde Anfragen); Abbruch über das
  Schließen der Verbindung. Eine Teilantwort bleibt gespeichert und ist gekennzeichnet.
- **Team-Opt-in gilt auch für Berater:innen** (O4 bleibt offen, aktuelle Antwort „ja“): Notizen und
  Gesprächsanfragen bilden einen eigenen Freigabebereich. Das Profil eines Teams geht nur zusammen mit
  freigegebenen Daten an ein Modell, Namen nie. Briefings werden nicht gespeichert.
- **Wochenüberblick je Person mit ihren Rechten** statt eines gemeinsamen Berichts; leere Überblicke
  werden nicht verschickt; Versand beanspruchen, dann senden (wie bei den Fristerinnerungen).
- **Pseudonymisierung im Tor, nicht in den Modulen** (ADR 0017); Standard an; nur externe Anbieter.

## Was Prüfungen aufgedeckt haben (und behoben wurde)

- **h3 schloss den Event-Stream zu früh:** `createEventStream` beendet ihn standardmäßig, sobald die
  Anfrage gelesen ist. Jetzt `autoclose: false` und Abbruch über `close` der Antwort.
- **Tests hingen von der Reihenfolge ab:** Der Briefing-Test verließ sich auf das Opt-in, das ein
  anderer Test ändert; der Digest-Test legte „Stilles Team“ an und brach damit je nach Dateireihenfolge
  den CRM-Listentest. Beide Tests setzen bzw. räumen ihre Daten jetzt selbst auf (Regel in `AGENTS.md`,
  Schuld T16).
- **Nicht existierendes Design-Token** `--kern-metric-space-xx-small` – ersetzt.
- **Rechte-Matrix** zeigte für den Bereich `ip` „undefined“ (seit Session 3) – Bezeichnungen und
  Datenklassen für alle Bereiche ergänzt.
- Testseitig: Zwei Teams mit „Beratungsnotiz“ im Wochenüberblick (strikter Locator) – auf den
  Listeneintrag von SolarSense eingegrenzt.

## Offen / bekannte Lücken

- **H9 (News zu Förderprogrammen)** nicht begonnen – verschoben auf Session 5. Vorher klären: Abruf
  fremder Quellen durch den Server (Allowlist, Schutz vor SSRF, Zeitplan) als ADR.
- **Claude und Mistral nicht gegen echte Dienste geprüft** (T15); die Schwelle für `mistral-embed`
  ist geschätzt.
- **Pseudonymisierung** erkennt keine Namen ohne Konto, keine Firmen und Adressen (O14, H13).
- **Empfänger:innen des Wochenüberblicks** (O13): heute alle Admins und Berater:innen mit allen Teams.
- Die Qualität der Briefings echter Modelle ist nicht bewertet; der Prompt ist nur mit dem Demo-Modell
  und in Tests geprüft.
- Mailversand des Wochenüberblicks nur mit dem Test-Sender geprüft.
- Weiterhin offen: **O1** (Lizenz/Marke des Reifegrad-Modells), **O4** (Opt-in für das Beratungsteam).

## Arbeitsweise in dieser Session

Durchgehend nacheinander, ohne parallele Agents; ein Commit je Story. Der Kontext wurde einmal
zusammengefasst, die Arbeit lief danach ohne Bruch weiter. Echte Dienste wurden mit Wegwerfskripten
unter `.data/tmp` geprüft (am Ende gelöscht).

## Nächster Schritt (Empfehlung für Session 5)

1. O4, O13 und O14 entscheiden lassen; Claude und Mistral mit Testschlüsseln prüfen (T15).
2. **H9 – News** (Layer `news`, Entwurf liegt vor): Quellen, Abruf als Job, Zusammenfassung über
   `runAi`, Kuratieren und Weiterleiten an Teams.
3. Danach wie geplant das **Mini-CRM der Teams** (C1–C3, B5, B7, B8).
