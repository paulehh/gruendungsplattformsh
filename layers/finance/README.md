# Modul `finance` – Preismodell und Finanzplanung

**Status:** in Vorbereitung, eingeplant für Session 6 (siehe `BACKLOG.md`).

Preise kalkulieren und die Finanzen über drei bis fünf Jahre planen – mit Szenarien und Export.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/finanzen`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Preismodellrechner: Kosten, Marge, Preis je Einheit
- Umsatz-, Kosten- und Liquiditätsplanung über 36 bis 60 Monate
- Szenarien (Basis, vorsichtig, optimistisch) im Vergleich
- Diagramme mit Tabellenansicht, Export als XLSX und CSV
- Einsicht für das Beratungsteam

## Rechte (bereits registriert)

| Aktion                | Bedeutung                                                   | Regel                      |
| --------------------- | ----------------------------------------------------------- | -------------------------- |
| `finance.plan.read`   | Preismodelle und Finanzplanung eines Teams ansehen          | `rules.advisorsAndOwnTeam` |
| `finance.plan.manage` | Preismodelle und Finanzplanung des eigenen Teams bearbeiten | `rules.ownTeamOnly`        |

**KI-Datenklasse:** `financial` – Kontextquelle für den Assistenten erst mit Team-Opt-in registrieren.

## Datenmodell-Entwurf

```mermaid
erDiagram
  TEAM ||--o{ FINANCE_SCENARIO : plant
  FINANCE_SCENARIO ||--o{ FINANCE_LINE : "Positionen"
  TEAM ||--o{ FINANCE_PRICE_MODEL : kalkuliert
  FINANCE_SCENARIO { text name boolean is_base int months }
  FINANCE_LINE { enum kind text label jsonb monthly_values }
  FINANCE_PRICE_MODEL { numeric unit_cost numeric margin_percent }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Geldbeträge als ganze Cent speichern; Rundungsregeln festlegen.
- Diagrammbibliothek für umfangreichere Charts (ECharts, siehe ADR 0008).
- XLSX-Export: Bibliothek auswählen und lokal bündeln.
