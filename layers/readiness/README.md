# Layer `readiness` – Reifegrad (Innovation Readiness Level)

Mehrdimensionales Reifegradmodell mit Selbst- und Fremdbewertung, Vergleich, Verlauf und Vorschlägen
fürs nächste Level. Im Code neutral „Readiness-Modell“.

## Ablauf

1. Das Team startet eine **Selbstbewertung** (öffnet bei Bedarf eine Bewertungsrunde), bewertet je
   Dimension Stufe 1–9 mit Begründung und gibt ab.
2. Das Beratungsteam gibt eine **Fremdbewertung** ab und sieht die abgegebene Selbstbewertung daneben.
3. Sind beide abgegeben, schließt die Runde. **Vergleich** (Radar, Dimension für Dimension, Tabelle)
   und **Verlauf** sind für beide Seiten sichtbar.
4. Das Beratungsteam erzeugt **Vorschläge** (Kriterien der nächsten Stufe plus KI-Empfehlungen mit
   Quelle), bearbeitet sie, gibt sie frei und weist sie als Aufgabe oder Meilenstein zu.

## Aufbau

| Bereich                                                                                       | Wo                                                                                                             |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Standardmodell 6 × 9 (eigene Texte), deutsch und englisch (M16)                               | `shared/default-model.ts`, `shared/default-model-en.ts`                                                        |
| Reine Logik: Vergleich, Abweichung, Sichtbarkeit, Verlauf, Regel-Vorschläge, nächster Schritt | `shared/logic.ts`                                                                                              |
| KI-Vertrag und Prüfung der Modellausgabe                                                      | `shared/ai.ts`, `shared/ai-output.ts`                                                                          |
| Schema                                                                                        | `server/db/schema.ts` (Modell, Dimension, Stufe, Runde, Bewertung, Einstufung, Vorschlag)                      |
| Services                                                                                      | `server/services/model.ts`, `rounds.ts`, `suggestions.ts`, `ai-suggester.ts`                                   |
| Prompt                                                                                        | `server/prompts/next-level-suggestions.ts`                                                                     |
| KI-Kontextquelle für den Assistenten                                                          | `server/plugins/ai-context.ts`                                                                                 |
| Hinweise anderer Module je Dimension (Erweiterungspunkt, ADR 0013)                            | `server/services/dimension-hints.ts`                                                                           |
| API                                                                                           | `server/api/readiness/**`                                                                                      |
| Seiten                                                                                        | `/reifegrad`, `/reifegrad/[teamId]`, `/reifegrad/[teamId]/bewertung/[assessmentId]`, `/admin/reifegrad-modell` |
| Reiter auf der Teamseite, Start-Widgets                                                       | `app/components/*.global.vue`                                                                                  |

## Regeln

- Entwürfe sieht nur die eigene Seite. Das Team sieht die Fremdbewertung erst nach eigener Abgabe.
- Abgegebene Bewertungen sind unveränderlich; je Team gibt es höchstens eine offene Runde.
- Maßgeblich für Vorschläge und Übersichten ist die Fremdbewertung, sonst die Selbstbewertung.
- Abweichung ab zwei Stufen gilt als „deutlich“ (`MAJOR_DEVIATION`).
- KI-Empfehlungen ohne gültige Quelle werden verworfen; höchstens zwei je Dimension.

## Hinweise anderer Module

Module zeigen neben einer Dimension einen kurzen Hinweis mit Link, z. B. Schutzrechte neben `ip`:

```ts
registerDimensionHintSource({ id, moduleId, load: (db, ctx, teamId) => DimensionHintDto[] })
// DimensionHintDto: dimensionKey, textKey + params (+ count für Pluralformen), detailKey,
// dayParams (Parameter, die als Kalendertag formatiert werden), to, linkKey, icon
```

Die Hinweise kommen mit `GET /api/readiness/teams/:teamId` und erscheinen im Vergleich bei der
Dimension mit passendem Schlüssel. Jede Quelle prüft die Rechte selbst.

Abhängigkeiten: `core`, `knowledge` (Artikel zu Stufen), `assistant` (KI-Tor). Offene Punkte: Epic A in
`BACKLOG.md`, Frage O1 (Lizenz und Marke des Modells).
