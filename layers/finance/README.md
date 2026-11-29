# Modul `finance` – Preismodell und Finanzplanung

**Status:** aktiv seit Session 6 (G1–G4). Entscheidungen: ADR 0020.

Gründungsteams kalkulieren Preise und planen Umsatz, Kosten und Liquidität über drei bis fünf Jahre,
vergleichen drei Szenarien und exportieren die Planung. Das Beratungsteam liest mit – auf der
Teamseite (Reiter „Finanzen“) und auf den Seiten des Teams.

## Oberflächen

- **`/finanzen`** – Gründer:innen mit einem Team landen direkt auf dessen Planung; sonst Liste der
  Teams.
- **`/finanzen/:teamId`** mit drei Bereichen (`?ansicht=planung|szenarien|preise`):
  - **Planung (G2):** Zeitraum (36, 48 oder 60 Monate ab einem Startmonat) und Anfangsbestand;
    Kennzahlen mit Warnung bei Finanzierungslücke; Positionen je Art (Umsatz, Kosten, Investition,
    Finanzierung) mit Summen je Planjahr, sortierbar per Schaltflächen; Jahresübersicht und
    Monatswerte je Planjahr als Tabellen.
  - **Szenarien (G3):** Annahmen von „vorsichtig“ und „optimistisch“, Kontostand am Monatsende als
    Liniendiagramm (`UiLineChart`) mit Legende und Tabellenansicht, Kennzahlen im Vergleich.
  - **Preise (G1):** Kalkulationen als Karten; Dialog mit variablen Kosten je Einheit, Aufschlag,
    Marge oder festem Preis, Umsatzsteuer, Fixkosten und Annahmen; das Ergebnis rechnet beim Tippen
    mit (Nettopreis, Bruttopreis, Deckungsbeitrag, Marge, Aufschlag, Gewinnschwelle in Einheiten).
  - **Exportieren (G4):** XLSX mit allen Szenarien oder CSV mit einem Szenario.
- **Team-Reiter `FinanceTeamTab`:** Kennzahlen des Basis-Szenarios und kalkulierte Preise.

## Rechte

| Aktion                | Bedeutung                                                          | Regel                      |
| --------------------- | ------------------------------------------------------------------ | -------------------------- |
| `finance.plan.read`   | Preismodelle und Finanzplanung eines Teams ansehen und exportieren | `rules.advisorsAndOwnTeam` |
| `finance.plan.manage` | Preismodelle und Finanzplanung des eigenen Teams bearbeiten        | `rules.ownTeamOnly`        |

Der Navigationseintrag „Finanzen“ gilt nur Gründer:innen (`finance.plan.manage`); das Beratungsteam
kommt über die Teamseite.

## Datenmodell

```mermaid
erDiagram
  TEAM ||--o{ FINANCE_PRICE_MODEL : kalkuliert
  TEAM ||--o| FINANCE_PLAN : plant
  FINANCE_PLAN ||--o{ FINANCE_LINE : "Positionen"
  FINANCE_PRICE_MODEL |o--o{ FINANCE_LINE : "Menge × Preis"
  FINANCE_PRICE_MODEL { jsonb cost_items enum method int rate_bp bigint price_cents int vat_bp bigint fixed_costs_cents jsonb assumptions }
  FINANCE_PLAN { text start_month int months bigint opening_balance_cents jsonb scenarios }
  FINANCE_LINE { enum kind text label int position jsonb source text note }
```

- Beträge in ganzen Cent (`bigint`), Sätze in Basispunkten (19 % = 1900); gerundet wird nur in
  `shared/money.ts` (`roundDiv`, halb weg von null).
- `finance_plan` höchstens einmal je Team; `finance_line.source` beschreibt die Berechnung
  (`recurring`, `once`, `units`, `manual`), die Monatswerte rechnet `projectPlan`.
- Eine Kalkulation, die eine Position nutzt, lässt sich nicht löschen (409); das Löschen eines Teams
  entfernt alles (Fremdschlüssel `no action` statt `restrict`, damit die Kaskade greift).
- Alle Tabellen mit `organization_id` und RLS; `team_id` auch an `finance_line` für die Rechte.

## Code

- `shared/money.ts`, `shared/pricing.ts` – Cent, Basispunkte, deutsche Eingaben; `calculatePrice`.
- `shared/plan.ts` – Monate, Quellen, Szenarien, `projectPlan`/`projectScenarios` (Browser und Server).
- `shared/projection.ts`, `shared/describe.ts`, `shared/format.ts` – Eingabe der Projektion aus dem
  DTO, Beschreibung einer Position („1.500,00 € monatlich, ab Feb. 2027“), Formate (de-DE).
- `server/services/prices.ts`, `plan.ts` – Fachlogik mit Rechteprüfung über `requireTeamAccess`.
- `server/services/export.ts` – Export mit dem ZIP-, XLSX- und CSV-Schreiber des Kerns (seit
  Session 7 in `layers/core/server/services/`); Text nur als Inline-String, CSV mit Schutz vor
  Formel-Injektion.
- API unter `/api/finance/teams/:teamId` (`GET`, `plan` `PUT`, `lines` `POST`, `prices` `POST`,
  `export` `GET ?format=xlsx|csv&scenario=base|cautious|optimistic`) sowie `/api/finance/lines/:id`
  (`PATCH`, `DELETE`, `move` `POST`) und `/api/finance/prices/:id` (`PATCH`, `DELETE`).

## Tests

- Unit: `tests/unit/money-pricing.test.ts`, `plan.test.ts`, `export.test.ts` (ZIP mit CRC-Prüfung
  zurückgelesen, XLSX ohne Formeln, CSV-Format).
- Integration: `tests/integration/finance.test.ts` (RLS, Rollen, fremde Organisation, Grenzen,
  Export).
- Browser: `e2e/tests/finance.spec.ts` (Gründerin kalkuliert, plant, vergleicht, exportiert;
  Beratung liest).

## Offene Punkte

- Umsatzsteuer-Zahllast, Zahlungsziele, Ertragsteuern, Abschreibungen, Darlehen mit Tilgungsplan
  (G5).
- Kontextquelle für den Assistenten mit Datenklasse `financial` und eigenem Freigabebereich (G6).
- Übersicht aller Teams für das Beratungsteam (G7); Kalkulationen sortieren und kopieren.
