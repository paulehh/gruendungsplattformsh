# Layer `assistant` – KI-Assistent mit Datenkontrolle

Chat auf Basis der Wissensdatenbank, eine Schnittstelle für mehrere Modelle und das zentrale Tor für
jeden KI-Aufruf der Plattform.

## Grundsätze

1. **Ein Tor:** Nur `runAi` (`server/services/ai.ts`) spricht mit einem Modell.
2. **Im Namen einer Person:** Kontext wird mit dem Request-Kontext dieser Person geladen (Policy und RLS).
3. **Zwei Filter vor jedem Aufruf:** Datenklassen-Matrix der Organisation je Modell, dann Opt-in des Teams.
4. **Audit-Eintrag je Aufruf** – auch bei Fehlern, ohne Inhalte.
5. **Eskalation nach Regeln**, unabhängig vom Modell; sie erzeugt eine Gesprächsanfrage im CRM.

## Aufbau

| Bereich                                                           | Wo                                                                            |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Datenklassen, Matrix, Opt-in, Filter (rein)                       | `shared/data-policy.ts`                                                       |
| Eskalationsregeln (rein)                                          | `shared/escalation.ts`                                                        |
| Provider: Demo-Modell, OpenAI-kompatibel (lokal, Mistral), Claude | `server/providers/*`                                                          |
| KI-Tor mit Audit                                                  | `server/services/ai.ts`                                                       |
| Registry der Kontextquellen                                       | `server/services/context-sources.ts` (Module melden sich per Nitro-Plugin an) |
| Chat (Abruf, Kontext, Eskalation)                                 | `server/services/chat.ts`                                                     |
| Einstellungen, Opt-in, Audit-Liste                                | `server/services/settings.ts`                                                 |
| Prompts (versioniert)                                             | `server/prompts/`                                                             |
| Seiten                                                            | `/assistent`, `/admin/ki`                                                     |

## Modelle einrichten

Über Umgebungsvariablen (siehe `.env.example`): `AI_LOCAL_BASE_URL` + `AI_LOCAL_MODEL` (z. B. Ollama
unter `http://localhost:11434/v1`), `MISTRAL_API_KEY`, `ANTHROPIC_API_KEY`. Nur eingerichtete Modelle
sind unter „KI-Einstellungen“ wählbar. Ohne Konfiguration antwortet das Demo-Modell, das lediglich die
gefundenen Quellen zusammenfasst.

In Session 1 wurde ausschließlich mit dem Demo-Modell und mit Test-Providern geprüft; die Adapter für
lokale Modelle, Mistral und Claude sind nicht gegen echte Dienste gelaufen.

## Neue Kontextquelle anmelden

```ts
// layers/<modul>/server/plugins/ai-context.ts
registerAiContextSource({
  id: '<modul>.<was>', moduleId: '<modul>', area: '<bereich>', dataClass: '<klasse>',
  load: (db, ctx, teamId) => /* über die eigenen Services mit ctx laden */,
})
```

Ein neuer Bereich braucht einen Eintrag in `CONSENT_AREAS` und Texte unter `assistant.consent.area`.
Bereiche heute: `readiness`, `tasks`, `ip` (Schutzrechte, Datenklasse `ip_confidential`, seit Session 3).

Offene Punkte: Epic H in `BACKLOG.md` (Streaming, Embeddings, Digest, News, Pseudonymisierung), Frage O3.
