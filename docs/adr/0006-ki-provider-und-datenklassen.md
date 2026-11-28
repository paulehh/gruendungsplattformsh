# ADR 0006: KI: Provider-Abstraktion, Datenklassen, Opt-in und Audit

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Der Assistent soll mit lokalen Modellen, der Mistral API und der Claude API arbeiten können. Welche
Daten ein Modell erhält, muss fein steuerbar und nachvollziehbar sein; der Assistent darf nie mehr
sehen als die Person, für die er arbeitet.

## Entscheidung

- **Eigene Provider-Schnittstelle** (`AiProvider.generate`) mit Adaptern: Demo-Modell (deterministisch,
  ohne Netz), OpenAI-kompatible Schnittstelle (lokale Modelle über Ollama/vLLM und Mistral API) und
  Claude API über das **offizielle SDK** (`@anthropic-ai/sdk`). Zugangsdaten kommen nur aus der
  Umgebung; welche Provider existieren, entscheidet die Serverkonfiguration, welchen eine Organisation
  nutzt, die Organisation.
- **Ein einziges Tor** für alle Modellaufrufe: `runAi` im Layer `assistant`. Jeder Aufruf
  1. handelt für eine konkrete Person (derselbe Request-Kontext wie in der API),
  2. filtert den Kontext nach der **Datenklassen-Matrix** der Organisation je Provider
     (`knowledge`, `team_internal`, `personal`, `financial`, `ip_confidential`) und nach dem
     **Opt-in des Teams** je Bereich,
  3. schreibt einen **Audit-Eintrag** – auch bei Fehlern – mit Provider, Modell, gesendeten und
     zurückgehaltenen Datenklassen, Datensatz-Referenzen, Prompt-Version und Token. Keine Inhalte.
- Voreinstellung: Modelle in eigener Infrastruktur dürfen alle Klassen, externe Dienste nur die
  Wissensdatenbank. Teamdaten sind grundsätzlich Opt-in.
- Kontext kommt über eine **Registry von Kontextquellen**; jede Quelle lädt über die Services ihres
  Moduls mit den Rechten der Person.
- **Eskalation** ist regelbasiert und unabhängig vom Modell (`shared/escalation.ts`): Sie erzeugt eine
  Gesprächsanfrage im CRM und wird dem Team offen mitgeteilt – auch wenn das Modell nicht erreichbar ist.
- **System-Prompts** liegen versioniert in `server/prompts/` des jeweiligen Moduls.
- Für Claude-Modelle mit serverseitigem Fallback ist dieser eingeschaltet; Ablehnungen (`refusal`)
  werden erkannt und im Audit-Log vermerkt. Standardmodell: `claude-opus-5-5` (per Umgebung änderbar).

## Alternativen

- Vercel AI SDK: hätte die Adapter verkürzt, bringt aber eine große Abhängigkeit für drei kleine Adapter.
- Datenklassen je Feld statt je Kontextstück: genauer, in Session 1 nicht nötig.
- Eskalation durch das Modell entscheiden lassen: nicht erklärbar und nicht testbar.

## Konsequenzen

- Neue Module müssen ihre Daten einer Datenklasse zuordnen und eine Kontextquelle registrieren.
- Die eigene Chat-Nachricht geht immer an das gewählte Modell; die Oberfläche weist bei externen
  Diensten darauf hin. Pseudonymisierung ist offen (H10).
- Für externe Anbieter sind Auftragsverarbeitung und Datenhaltung zu klären (O3).
- Streaming, Embeddings und Hintergrund-Reports fehlen noch (H6, D5, H8).
