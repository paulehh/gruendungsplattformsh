# ADR 0013: Erweiterungspunkte zwischen Modulen

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 3)

## Kontext

Schutzrechte (Layer `ip`) sollen außerhalb ihrer eigenen Seiten erscheinen: Fristen im Kalender des
CRM und im iCal-Abo, ein Hinweis neben der Dimension „IP“ im Reifegrad-Vergleich, Kontext für den
KI-Assistenten. Module dürfen nicht auf Tabellen anderer Module zugreifen (AGENTS.md), und der Kern
soll dafür nicht angefasst werden. Der Assistent hatte mit `registerAiContextSource` bereits ein
solches Muster.

## Entscheidung

- **Das Modul, das Daten anzeigt, besitzt den Erweiterungspunkt** – eine Registry in seinen
  `server/services/`:
  - `registerCalendarSource` (crm): ganztägige Einträge für Kalender und iCal-Abo,
  - `registerDimensionHintSource` (readiness): Hinweise je Dimension im Vergleich,
  - `registerAiContextSource` (assistant): Kontext mit Datenklasse und Opt-in-Bereich.
- **Das Modul mit den Daten meldet sich an** – die Quellen stehen in seinen Services
  (`layers/ip/server/services/integrations.ts`), ein Nitro-Plugin registriert sie. Tests registrieren
  dieselben Objekte.
- **Jede Quelle prüft die Rechte der aufrufenden Person selbst** (über die eigenen Services mit `ctx`)
  und läuft in der Transaktion der Anfrage. Die Registry überspringt Quellen abgeschalteter Module.
- **Texte bleiben im Modul:** Quellen liefern i18n-Schlüssel und Parameter für die Oberfläche; für
  Texte außerhalb des Browsers (iCal) liefern sie den fertigen Text aus ihrer eigenen `de.json`.
- Erlaubte Abhängigkeiten ergänzen sich dadurch um `crm ← ip`, `readiness ← ip`, `assistant ← ip`
  (nur Services und Typen des Erweiterungspunkts).

## Alternativen

- Ereignisse über den Kern (Event-Bus): mehr Infrastruktur, schwerer zu testen, Rechteprüfung verteilt.
- Der Kalender liest die Fristen selbst: Zugriff auf fremde Tabellen, Kopplung in falscher Richtung.
- Eine allgemeine Registry im Kern: der Kern müsste jeden Anwendungsfall kennen.

## Konsequenzen

- Neue Module können dieselben Punkte nutzen (z. B. Finanzplanung → Hinweis bei „Finanzierung“).
- Die Registries sind prozesslokal; sie werden beim Start jeder Instanz gleich gefüllt.
- Eine Lint-Regel für die Abhängigkeitsrichtung fehlt weiterhin (T13).
