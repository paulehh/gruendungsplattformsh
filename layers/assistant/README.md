# Layer `assistant` – KI-Assistent mit Datenkontrolle

Chat auf Basis der Wissensdatenbank, eine Schnittstelle für mehrere Modelle und das zentrale Tor für
jeden KI-Aufruf der Plattform.

## Grundsätze

1. **Ein Tor:** Nur `runAi` (`server/services/ai.ts`) spricht mit einem Modell.
2. **Im Namen einer Person:** Kontext wird mit dem Request-Kontext dieser Person geladen (Policy und RLS).
3. **Zwei Filter vor jedem Aufruf:** Datenklassen-Matrix der Organisation je Modell, dann Opt-in des
   Teams. Das Opt-in bindet das Beratungsteam nur bei externen Modellen (`waivesConsent`, ADR 0018);
   das Audit-Log vermerkt jede Anfrage, die Teamdaten ohne Freigabe genutzt hat (`consent_waived`).
4. **Audit-Eintrag je Aufruf** – auch bei Fehlern, ohne Inhalte.
5. **Eskalation nach Regeln**, unabhängig vom Modell; sie erzeugt eine Gesprächsanfrage im CRM.

## Aufbau

| Bereich                                                           | Wo                                                                            |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Datenklassen, Matrix, Opt-in, Filter (rein)                       | `shared/data-policy.ts`                                                       |
| Eskalationsregeln (rein)                                          | `shared/escalation.ts`                                                        |
| Provider: Demo-Modell, OpenAI-kompatibel (lokal, Mistral), Claude | `server/providers/*`                                                          |
| Embeddings: Demo (Trigramme), lokal, Mistral                      | `server/providers/embeddings.ts`, `mock-embedding.ts`                         |
| KI-Tor mit Audit                                                  | `server/services/ai.ts`                                                       |
| Embedding-Tor, Indexierung der Wissensdatenbank                   | `server/services/embeddings.ts`, Job in `server/plugins/knowledge-index.ts`   |
| Registry der Kontextquellen                                       | `server/services/context-sources.ts` (Module melden sich per Nitro-Plugin an) |
| Chat (Abruf, Kontext, Eskalation)                                 | `server/services/chat.ts`                                                     |
| Chat als Stream (Server-Sent Events, Abbruch)                     | `server/api/assistant/chat/stream.post.ts`, Parser `shared/sse.ts`            |
| Team-Briefing für das Beratungsteam (H7)                          | `server/services/briefing.ts`, Tab `AssistantBriefingTab`                     |
| Eigene Kontextquellen (Aufgaben, CRM)                             | `server/services/builtin-sources.ts`                                          |
| Geteilte Unterhaltungen (H18, ADR 0026)                           | `server/services/conversation-shares.ts`, `AssistantShareDialog`              |
| Pseudonymisierung vor externen Aufrufen (H10)                     | `shared/pseudonym.ts`, Personen aus `server/services/pseudonyms.ts`           |
| Einstellungen, Opt-in, Audit-Liste                                | `server/services/settings.ts`                                                 |
| Prompts (versioniert)                                             | `server/prompts/`                                                             |
| Seiten                                                            | `/assistent`, `/admin/ki`                                                     |

## Modelle einrichten

Zulässig sind nur Claude, Mistral und lokale Modelle (ADR 0015). Über Umgebungsvariablen (siehe
`.env.example`): `AI_LOCAL_BASE_URL` + `AI_LOCAL_MODEL` (z. B. Ollama unter
`http://localhost:11434/v1`), `MISTRAL_API_KEY`, `ANTHROPIC_API_KEY`. Nur eingerichtete Modelle sind
unter „KI-Einstellungen“ wählbar. Ohne Konfiguration antwortet das Demo-Modell, das lediglich die
gefundenen Quellen zusammenfasst.

**Semantische Suche** (ADR 0016): `AI_LOCAL_EMBEDDING_MODEL` (z. B. `bge-m3`, `ollama pull bge-m3`)
oder Mistral (`MISTRAL_EMBEDDING_MODEL`, Standard `mistral-embed`); Voreinstellung
`AI_DEFAULT_EMBEDDING_PROVIDER` (`mock`, `local`, `mistral`, `none`). Claude bietet keine Embeddings an.

Geprüft gegen echte Dienste: der lokale Embedding-Adapter mit `bge-m3` und das Streaming des
OpenAI-kompatiblen Adapters mit `ministral-3:8b`, beide über Ollama (Session 4). Die Adapter für Mistral
und Claude sind weiterhin nur mit Test-Providern geprüft (Claude über den `fetch`-Haken des SDK).

## Streaming

Die Oberfläche fragt `POST /api/assistant/chat/stream` und bekommt Server-Sent Events: `start`
(Unterhaltung und gespeicherte Frage), `delta` (Textstück), `done` (gespeicherte Antwort) oder `error`
(`{ code }`). Alle Provider streamen; Claude mit serverseitigem Fallback (ein Wechsel mitten im Stream
behält den bisherigen Text, eine Ablehnung der ganzen Kette verwirft ihn). „Antwort abbrechen“ oder ein
geschlossener Tab beendet den Modellaufruf: Die Teilantwort wird als `cancelled` gespeichert, der
Audit-Eintrag erhält den Status „abgebrochen“. Der wachsende Text steht außerhalb der Live-Region;
Screenreader hören die fertige Antwort einmal. `AI_MOCK_STREAM_DELAY_MS` verlangsamt das Demo-Modell,
damit das Streaming sichtbar ist. `POST /api/assistant/chat` antwortet weiterhin in einem Stück.

## Neue Kontextquelle anmelden

```ts
// layers/<modul>/server/plugins/ai-context.ts
registerAiContextSource({
  id: '<modul>.<was>', moduleId: '<modul>', area: '<bereich>', dataClass: '<klasse>',
  visibleTo: ['team', 'advisory'], // oder ['advisory'] für Interna der Beratung
  load: (db, ctx, teamId) => /* über die eigenen Services mit ctx laden */,
})
```

`visibleTo` sagt, wer die Angaben ohnehin sehen darf; eine Angabe kann es überschreiben (z. B. eine
Aufgabe nur für die Beratung). Davon hängt ab, mit wem sich eine Unterhaltung teilen lässt (H18).

Ein neuer Bereich braucht einen Eintrag in `CONSENT_AREAS` und Texte unter `assistant.consent.area`.
Bereiche heute: `readiness`, `tasks`, `ip` (Schutzrechte, Datenklasse `ip_confidential`, seit Session 3),
`advisory` (Notizen und Gesprächsanfragen als `personal`, Termine als `team_internal`, seit Session 4).
Quellen für Kern und CRM meldet der Assistent selbst an (`builtin-sources.ts`), weil diese Layer unter
ihm liegen; Tests rufen `registerBuiltinSources()` auf.

## Durchsuchbare Quellen anderer Module (H16)

Neben der Wissensdatenbank kann ein Modul Datensätze anbieten, die zu einer Frage passen – öffentliche
Informationen (`knowledge`), keine Teamdaten:

```ts
// layers/<modul>/server/plugins/integrations.ts
registerAiSearchSource({
  id: '<modul>.<was>', moduleId: '<modul>', dataClass: 'knowledge',
  search: (db, ctx, { question, teamId, limit }) => /* nur, was ctx selbst lesen darf; je Treffer visibleTo */,
})
```

Treffer werden wie Artikel nummeriert zitiert und unter der Antwort verlinkt (`href`: Pfad der
Plattform oder externe Adresse, dann in neuem Tab). Erste Quelle: Förderprogramme aus `news`.
Antworten vor H16 speicherten nur Artikel (`articleId`, `slug`); `toSourceDto` liest beide Formen.

## Team-Briefing (H7)

Tab „KI-Briefing“ auf der Teamseite (`assistant.briefing.use`, nur Beratungsteam): Stand, offene Punkte
und Vorschläge für das nächste Gespräch, gestreamt wie der Chat (`POST /api/assistant/teams/:id/briefing`).
Grundlage sind die Kontextquellen des Teams mit den Rechten der Berater:in; die Datenklassen-Matrix
gilt wie bei jedem Aufruf, das Opt-in des Teams bei externen Modellen (O4, ADR 0018). Ohne verwendbare
Teamdaten fragt die Plattform kein Modell (`runAi({ requires })`, Status `no_data`). Das Profil (Phase, Kurzbeschreibung, seit wann
in Beratung) geht nur zusammen mit freigegebenen Daten hinaus, Namen nie. Das Briefing wird nicht
gespeichert; die Berater:in kann es als interne Notiz übernehmen.

## Pseudonymisierung (H10)

Vor jedem Aufruf eines **externen** Modells (Claude, Mistral – Chat und Embeddings) ersetzt `runAi`
bzw. `runEmbedding` Namen aller Personen der Organisation (voller Name und Namensteile ab drei
Zeichen, auch im Genitiv), E-Mail-Adressen und Telefonnummern durch Platzhalter (`[Person 1]`,
`[E-Mail 1]`, `[Telefon 1]`). Die Zuordnung liegt nur im Speicher dieses einen Aufrufs; die Antwort
wird lokal zurückübersetzt, beim Streaming hält die Plattform einen unvollständigen Platzhalter kurz
zurück. Der Systemprompt bekommt einen Hinweis, Platzhalter unverändert zu übernehmen. Lokale Modelle
bekommen den Originaltext. Der Audit-Eintrag vermerkt `pseudonymized`; die Organisation kann die
Funktion unter „KI-Einstellungen“ abschalten (Standard: an, ADR 0017).

Grenzen: Namen von Personen ohne Konto (z. B. Mentor:innen in einer Notiz) und Firmennamen erkennt die
Plattform nicht; dafür bleibt die Datenklassen-Matrix die eigentliche Schranke. Namensteile unter drei
Zeichen („Al“) ersetzt sie nur als Teil des vollen Namens; ein Name, der zugleich ein Wort ist („Koch“),
trifft selten auch dieses Wort.

Offene Punkte: Epic H in `BACKLOG.md` (News).

## Geteilte Unterhaltungen (H18)

Die Person, die eine Unterhaltung führt, teilt sie lesend mit dem Team, auf das sie sich bezieht
(dessen Gründer:innen), und/oder dem Beratungsteam (Berater:innen und Admins) –
`PUT /api/assistant/conversations/:id/shares` mit `{ audiences }`. Geteilt wird die Unterhaltung,
nicht ein Stand: Spätere Antworten lesen die Empfänger:innen mit (`GET …/conversations/shared` listet
sie, `GET …/conversations/:id` öffnet sie lesend). Regeln (ADR 0026):

- Jede Antwort speichert in `meta.visibleTo`, welche Kreise alle verwendeten Angaben sehen dürfen.
  Ein Kreis lässt sich nur hinzufügen, wenn ihn jede bisherige Antwort enthält
  (`conversation_not_shareable`). Antworten von vor H18 gelten als nur für die eigene Seite sichtbar.
- Solange geteilt ist, lässt der Chat Angaben weg, die nicht alle Empfänger:innen sehen dürfen, und
  markiert die Antwort mit `limitedByShare`.
- Teilen und Widerrufen stehen im Protokoll; die Freigabe endet mit der Unterhaltung oder dem Team.
