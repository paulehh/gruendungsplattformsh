# ADR 0015: Zulässige KI-Anbieter: Claude, Mistral und lokale Modelle

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 4)
- **Entschieden von:** Projektleitung (offene Frage O3)

## Kontext

ADR 0006 hat eine Provider-Schnittstelle mit drei Adaptern eingeführt, ließ aber offen, welche externen
Anbieter überhaupt in Frage kommen (O3). Mit Embeddings (D5), Team-Zusammenfassungen (H7) und
News-Zusammenfassungen (H9) gehen mehr Aufrufe an Modelle; die Liste der erlaubten Anbieter muss
deshalb fest sein, bevor weitere Funktionen dazukommen.

## Entscheidung

- **Zulässig sind genau drei Anbieter:**
  1. **Claude** (Anthropic, Claude API, offizielles SDK),
  2. **Mistral** (Mistral AI, La Plateforme `api.mistral.ai`),
  3. **lokale Modelle** auf eigener Infrastruktur oder bei einem deutschen Hoster, angesprochen über
     eine OpenAI-kompatible Schnittstelle (Ollama, vLLM, …).
- Dazu kommt das **Demo-Modell** ohne KI für Entwicklung, Tests und Vorführungen.
- `PROVIDER_IDS` (`layers/assistant/shared/data-policy.ts`) ist die abschließende Liste. Ein weiterer
  Anbieter, auch einer, der „nur“ Embeddings liefert, braucht eine neue Entscheidung und ein neues ADR.
- **Embeddings** kommen nur von Mistral (`mistral-embed`) oder einem lokalen Modell. Anthropic bietet
  keine eigenen Embedding-Modelle an; der dafür empfohlene Drittanbieter ist nicht zulässig.
- **„Lokal“ heißt: Die Organisation betreibt den Endpunkt selbst oder lässt ihn im Auftrag betreiben.**
  Die Plattform behandelt `AI_LOCAL_BASE_URL` als interne Infrastruktur und gibt dem Modell
  voreingestellt alle Datenklassen frei. Ein öffentlicher Dienst darf dort deshalb nicht eingetragen
  werden; das steht in `.env.example` und in der Betriebsdokumentation.
- Voreinstellungen aus ADR 0006 bleiben: Externe Dienste (Claude, Mistral) erhalten nur die
  Wissensdatenbank, bis die Organisation weitere Datenklassen freigibt; Teamdaten bleiben Opt-in.

## Alternativen

- **Weitere Anbieter offenhalten** (OpenAI, Google, Azure): mehr Auswahl, aber weitere
  Auftragsverarbeitungen und Drittlandübermittlungen, die jede Hochschule einzeln prüfen müsste.
- **Nur lokale Modelle:** datenschutzrechtlich am einfachsten, aber für viele Beratungsstellen ohne
  eigene GPU-Server nicht nutzbar.
- **Claude über einen Cloud-Marktplatz** (z. B. AWS Bedrock in Frankfurt) statt direkt: möglich,
  wäre aber ein eigener Adapter und ein weiterer Vertragspartner. Zurückgestellt, bis eine
  Organisation es konkret braucht.

## Konsequenzen

- Vor dem Einschalten von Claude oder Mistral schließt die Organisation einen
  **Auftragsverarbeitungsvertrag** mit dem Anbieter und prüft Ort der Verarbeitung und
  Aufbewahrung (Datenschutzbeauftragte). Die Plattform weist auf der Seite „KI-Einstellungen“ darauf hin.
- Neue KI-Funktionen dürfen keinen eigenen Anbieter mitbringen; sie nutzen `runAi` (Text) bzw. das
  Embedding-Tor im Layer `assistant`.
- Die semantische Suche funktioniert ohne Mistral oder lokales Modell nicht; die Plattform fällt dann
  auf die Volltextsuche zurück.
