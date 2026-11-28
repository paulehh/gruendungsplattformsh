# ADR 0011: Suche und RAG: PostgreSQL-Volltext jetzt, pgvector vorbereitet

- **Status:** akzeptiert, ergänzt durch ADR 0016 (semantische Suche, Session 4)
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Die Wissensdatenbank braucht eine Suche für Menschen und einen Abruf für den Assistenten (RAG).
Ziel ist semantische Suche mit pgvector; in Session 1 gab es weder ein Embedding-Modell noch
Hintergrundjobs.

## Entscheidung

- Artikel haben eine generierte `tsvector`-Spalte (deutsche Konfiguration, Titel stärker gewichtet)
  mit GIN-Index. Die Suche der Oberfläche verlangt alle Begriffe.
- Für RAG werden Artikel beim Speichern in **Abschnitte** (`knowledge_chunk`) zerlegt. Der Abruf
  verknüpft die deutschen Wortstämme einer Frage mit ODER und liefert je Artikel den besten Abschnitt.
- Die Spalte `embedding` (pgvector ohne feste Dimension) und `embedding_model` sind **vorbereitet,
  aber leer**. So können später verschiedene Embedding-Modelle nebeneinander bestehen.
- Sichtbarkeit (Entwürfe, „nur Beratungsteam“) wird im Service erzwungen – auch für den KI-Kontext.

## Alternativen

- Sofort Embeddings mit einem Hash-Verfahren als Platzhalter: hätte die Pipeline gezeigt, aber keine
  bessere Suche geliefert.
- Externe Suchmaschine: zusätzlicher Dienst ohne Not.

## Konsequenzen

- Treffer bei frei formulierten Fragen sind teils unscharf (Schuld T5).
- Hybrid-Suche (Volltext plus Vektor) und das Berechnen der Embeddings als Hintergrundjob folgen in
  Session 4 (D5).
