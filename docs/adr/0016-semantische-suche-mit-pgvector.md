# ADR 0016: Semantische Suche mit pgvector und hybrider Gewichtung

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 4)
- **Ergänzt:** ADR 0011 (Volltext jetzt, pgvector vorbereitet)

## Kontext

Die Volltextsuche findet nur, was dieselben Wörter benutzt. Fragen wie „Woher bekomme ich Geld?“
oder „Wie schütze ich meine Idee?“ treffen die passenden Artikel deshalb oft nicht (Schuld T5). Die
Spalte `knowledge_chunk.embedding` war seit Session 1 vorbereitet. Zulässig sind nur Claude, Mistral und
lokale Modelle (ADR 0015); Claude bietet keine eigenen Embeddings an.

## Entscheidung

- **Vektoren je Abschnitt** in `knowledge_chunk.embedding` (pgvector ohne feste Dimension) mit
  `embedding_model`. Gesucht wird nur unter Vektoren desselben Modells und derselben Dimension; ein
  Modellwechsel macht alte Vektoren wirkungslos, bis neu indexiert ist.
- **Verfahren je Organisation** (`ai_settings.embedding_provider_id`): Demo-Verfahren (Trigramme, ohne
  KI), lokales Modell (z. B. `bge-m3` über Ollama) oder Mistral (`mistral-embed`), oder „aus“.
  Voreinstellung aus `AI_DEFAULT_EMBEDDING_PROVIDER`. Das Verfahren muss die Datenklasse `knowledge`
  erhalten dürfen, sonst ist die semantische Suche aus.
- **Embedding-Tor im Layer `assistant`** (`server/services/embeddings.ts`), das Gegenstück zu `runAi`:
  Jeder Aufruf handelt für eine Person, prüft die Datenklassen-Matrix und schreibt einen Audit-Eintrag
  (`knowledge_index` mit den Abschnitts-IDs, `search` ohne Datenklasse, weil die Suchanfrage die
  eigene Eingabe der Person ist). Wiederholte Suchanfragen (Blättern) werden zehn Minuten
  zwischengespeichert und nicht erneut gesendet.
- **Erweiterungspunkt `registerKnowledgeEmbedder`** im Layer `knowledge`: Die Wissensdatenbank besitzt
  Vektoren und Suche, der Assistent meldet sich als Embedder an. So bleibt die Richtung
  `knowledge ← assistant` erhalten.
- **Indexierung als Hintergrundjob** `assistant.knowledge-index` (pg-boss, Policy `stately`, Schlüssel =
  Organisation): höchstens ein wartender und ein laufender Lauf je Organisation. Ausgelöst nach dem
  Commit von Anlegen, Ändern und Import eines Artikels, nach dem Speichern der KI-Einstellungen und über
  „Jetzt indexieren“; der Lauf handelt für die auslösende Person (`buildContextForUser`) und braucht
  das Recht `knowledge.article.manage`.
- **Hybride Suche:**
  - _RAG (Assistent):_ Wort-Kanal (ODER-verknüpfte Wortstämme) und Vektor-Kanal (Ähnlichkeit ab
    Schwelle) werden je Kanal relativ zum besten Treffer auf 0…1 skaliert und je zur Hälfte addiert.
    Eine reine Rangfusion (RRF) hat im Test schwache Treffer auf häufige Wörter vor den klar besten
    Vektortreffer gestellt.
  - _Liste der Wissensdatenbank:_ Wort-Treffer wie bisher (alle Begriffe), dazu Artikel mit ähnlicher
    Bedeutung; diese sind in der Oberfläche als „Gefunden über ähnliche Bedeutung“ gekennzeichnet.
- **Schwellen je Modell** als Heuristik (`AI_EMBEDDING_MIN_SIMILARITY` überschreibt): lokal 0,5
  (gemessen mit `bge-m3`: passende Artikel 0,52–0,60, Fragen ohne passenden Artikel höchstens 0,37),
  Demo 0,34, Mistral 0,72 (noch nicht gemessen).
- **Exakte Suche ohne ANN-Index:** Die Wissensdatenbank einer Organisation umfasst Dutzende bis wenige
  Tausend Abschnitte. Ein HNSW-Index bräuchte eine feste Dimension je Modell.
- Ohne Vektor (aus, Fehler, Matrix) fällt jede Suche still auf den Volltext zurück.

## Alternativen

- **Vektoren in einer eigenen Tabelle je Modell:** erlaubt mehrere Modelle gleichzeitig, verdoppelt aber
  Speicher und Logik für einen Fall, der selten vorkommt.
- **Reciprocal Rank Fusion:** einfach und ohne Skalen, im Test mit `bge-m3` aber schlechter (siehe oben).
- **Suchanfrage nur lokal einbetten:** würde Mistral als Verfahren ausschließen. Stattdessen weist die
  Oberfläche darauf hin, wenn Suchbegriffe an einen externen Dienst gehen.

## Konsequenzen

- Die Schwelle für Mistral muss mit echten Daten gemessen werden, bevor eine Organisation Mistral für
  die Suche nutzt.
- Instanzen mit `JOBS_ENABLED=false` können keine Indexierung anstoßen; das übernimmt die Instanz mit
  Jobs (Hinweis auf „KI-Einstellungen“).
- Jede Chat-Frage erzeugt mit eingeschalteter semantischer Suche zwei Audit-Einträge (Suche und Antwort).
- Ab einigen zehntausend Abschnitten je Organisation braucht es einen Index je Modell (Teilindex mit
  fester Dimension).
