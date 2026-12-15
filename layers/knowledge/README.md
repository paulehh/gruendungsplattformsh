# Layer `knowledge` – Wissensdatenbank

Artikel, Vorlagen, Checklisten und Links für Gründungsteams und Beratungsteam: durchsuchbar,
kategorisiert, mit Readiness-Stufen verknüpft („Was hilft mir für Stufe X in Dimension Y?“) und
Wissensgrundlage des KI-Assistenten (RAG).

## Sichtbarkeit (wichtigste Regel)

| Wer                               | sieht                                             |
| --------------------------------- | ------------------------------------------------- |
| Beratungsteam (Admin, Berater:in) | alles, auch Entwürfe und „Nur Beratungsteam“      |
| Gründer:innen                     | nur `status = published` **und** `audience = all` |

Die Regel steht an genau einer Stelle (`articleVisibility()` in `server/services/articles.ts`) und gilt
für Liste, Detail, Kategorienzähler, Suche und Retrieval. Verborgene Artikel antworten mit 404.
Retrieval (`retrieveForQuestion`, `findArticlesForReadiness`) verwendet zusätzlich **nie Entwürfe** –
auch nicht für das Beratungsteam.

**Spickzettel (D9):** Fragen und Antworten des Beratungsteams sind Artikel vom Typ `faq` (Frage =
Titel, Antwort = Markdown). Ihre Zielgruppe ist immer `advisors` – erzwungen von `audienceForType`
beim Anlegen, Ändern und Import und von der Prüfregel `knowledge_article_faq_advisors` in der
Datenbank. Damit gelten alle Regeln oben: Gründer:innen sehen sie nirgends, der Assistent findet sie
nur für das Beratungsteam. Eigene Ansicht `/wissen/spickzettel` (`knowledge.faq.read`), nach
Kategorien gruppiert und durchsuchbar.

## Datenmodell

```mermaid
erDiagram
  knowledge_category ||--o{ knowledge_article : gliedert
  knowledge_article ||--o{ knowledge_article_link : "hilft bei"
  knowledge_article ||--o{ knowledge_chunk : "zerlegt in"
  knowledge_category { uuid id  text name  text slug  int position }
  knowledge_article {
    uuid id  text title  text slug  text summary  text body
    enum type  enum status  enum audience  enum source
    text external_id  text_array tags  tsvector search
  }
  knowledge_article_link { text dimension_key  int level_min  int level_max }
  knowledge_chunk { int position  text heading  text content  tsvector search  vector embedding  text embedding_model }
```

- Alle Tabellen haben `organization_id` + RLS (`tenantIsolation`).
- `slug` ist pro Organisation eindeutig und bleibt beim Umbenennen stabil (Links brechen nicht).
- `external_id` ist pro Organisation eindeutig, wenn gesetzt (Upsert-Schlüssel des Imports).
- `knowledge_article_link` verweist per **Schlüssel** auf eine Readiness-Dimension (`customer`,
  `technology`, `business_model`, `ip`, `team`, `funding`), ohne Fremdschlüssel ins Readiness-Modul.
- `search` (Artikel und Chunks) sind generierte `tsvector`-Spalten mit der Konfiguration `german` und
  GIN-Index. Artikel: Titel (A), Kurzbeschreibung (B), Text (C). Chunk: Überschrift (A), Inhalt (B).

## Suche und RAG

Alles läuft in PostgreSQL, Nutzereingaben erreichen SQL ausschließlich als gebundene Parameter.

| Funktion (`server/services/search.ts`) | Zweck                            | Verfahren                                                                                            |
| -------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `searchKnowledge`                      | Suche in der Oberfläche          | `websearch_to_tsquery` (alle Begriffe), `ts_rank`                                                    |
| `retrieveForQuestion`                  | Retrieval für den KI-Assistenten | Wörter der Frage ODER-verknüpft, `ts_rank_cd` über **Chunks**, bester Chunk je Artikel als `excerpt` |
| `findArticlesForReadiness`             | Artikel zu Dimension + Stufe     | Verknüpfungen, engster Stufenbereich zuerst                                                          |

Andere Module greifen nur über diese Funktionen zu. Option `forFounders: true` schränkt auf die Sicht
der Gründungsteams ein – nötig, wenn das Ergebnis einem Team gezeigt wird (z. B. freigegebene
Vorschläge). `retrieveForQuestion` kennt zusätzlich `minScore` (0…1), weil bei ODER-Verknüpfung schon
ein gemeinsames Wort ein Treffer ist.

Die Artikelliste (`GET /api/knowledge/articles?q=`) findet zusätzlich Teilwörter im Titel und liefert
einen Textauszug, in dem Treffer mit zwei Markerzeichen (`HIGHLIGHT_START`/`HIGHLIGHT_END`) umschlossen
sind. `<KnowledgeHighlight>` rendert daraus `<mark>` – der Server liefert nie HTML.

**Chunks** (`shared/chunking.ts`) entstehen synchron bei jedem Speichern: Absätze werden bis ca. 1000
Zeichen gepackt (maximal 1200), Abschnittsüberschriften wandern mit. Die Kurzbeschreibung ist Teil des
ersten Chunks.

### Semantische Suche (seit Session 4, ADR 0016)

- Vektoren je Chunk in `embedding` mit `embedding_model`. Berechnet werden sie ausschließlich vom
  Assistenten: Er meldet sich über `registerKnowledgeEmbedder` (`server/services/embedder.ts`) an und
  indexiert per Hintergrundjob über `listChunksToEmbed` / `storeChunkEmbeddings`
  (`server/services/embeddings.ts`, Recht `knowledge.article.manage`).
- Handler, die Artikel ändern, rufen nach dem Commit `requestKnowledgeIndexing(ctx)` auf.
- Suchhandler berechnen den Vektor der Anfrage **vor** der Transaktion (`embedSearchQuery`) und geben ihn
  als `queryVector` an `listArticles` bzw. `retrieveForQuestion` weiter. `semanticArticles` liefert den
  besten Chunk je Artikel ab der Schwelle des Modells, mit derselben Sichtbarkeitsregel.
- RAG fusioniert Wort- und Vektor-Kanal (`fuseRankings`, relativ skaliert, je zur Hälfte); die Liste
  nimmt Artikel mit ähnlicher Bedeutung zu den Wort-Treffern hinzu (`match: 'meaning'`).
- Ohne Embedder, bei abgeschalteter Suche oder Fehlern gilt nur der Volltext.

## API (`/api/knowledge`)

| Methode + Pfad                                                   | Recht                       | Zweck                                          |
| ---------------------------------------------------------------- | --------------------------- | ---------------------------------------------- |
| `GET articles?q=&categoryId=&tag=&type=&status=&page=&pageSize=` | `knowledge.article.read`    | Liste `{ items, total, page, pageSize }`       |
| `GET articles/[ref]`                                             | `knowledge.article.read`    | Detail per Slug (oder ID)                      |
| `POST articles`                                                  | `knowledge.article.manage`  | anlegen                                        |
| `PATCH articles/[ref]`, `DELETE articles/[ref]`                  | `knowledge.article.manage`  | ändern/löschen (`ref` = ID)                    |
| `GET categories`                                                 | `knowledge.article.read`    | Kategorien mit Zahl sichtbarer Artikel         |
| `POST categories`, `PATCH/DELETE categories/[id]`                | `knowledge.category.manage` | verwalten, `{ move: 'up' \| 'down' }` sortiert |
| `POST import`                                                    | `knowledge.import.run`      | Import bzw. Vorschau                           |
| `GET faq?q=`                                                     | `knowledge.faq.read`        | Spickzettel `{ groups, total }` (D9)           |

Seiten: `/wissen`, `/wissen/[slug]`, `/wissen/neu`, `/wissen/[slug]/bearbeiten`, `/wissen/kategorien`,
`/wissen/import`, `/wissen/spickzettel`.

## Import (Platzhalter für den Export der bisherigen Gründerplattform)

`POST /api/knowledge/import` mit `{ format: 'json' | 'csv', content, dryRun, defaultStatus }`.
`dryRun: true` (Standard) schreibt nichts und liefert je Zeile Aktion und Fehlercodes; `dryRun: false`
importiert in einer Transaktion und liefert `created/updated/skipped`. Beispiele: `samples/`.

- **JSON:** Liste von Objekten oder ein Objekt, das eine Liste enthält (`{ "articles": [...] }`).
- **CSV:** Kopfzeile, Trennzeichen `;`, `,` oder Tab (automatisch erkannt), Felder in `"…"` dürfen
  Trennzeichen und Zeilenumbrüche enthalten, `""` steht für ein Anführungszeichen. Maximal 500 Zeilen, 2 MB.

| Feld                   | Aliasse                                         | Hinweis                                                |
| ---------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| `title`                | Titel, Name                                     | Pflicht                                                |
| `summary`              | Zusammenfassung, Kurzbeschreibung, Beschreibung |                                                        |
| `body`                 | Inhalt, Text                                    | Markdown                                               |
| `category`             | Kategorie, Rubrik                               | wird per Name gefunden oder neu angelegt               |
| `tags`                 | Schlagworte, Stichworte                         | Liste oder mit `,` `;` `\|` getrennt                   |
| `type`                 | Typ, Art                                        | Artikel, Vorlage, Checkliste, Link, Spickzettel (faq)  |
| `url`                  | Link                                            | nur http(s); Pflicht beim Typ Link                     |
| `externalId`           | Externe ID, ID                                  | vorhandener Artikel mit derselben ID wird aktualisiert |
| `dimensionKey`         | Dimension                                       | Schlüssel oder deutscher Name (Kunde, Technologie, …)  |
| `levelMin`, `levelMax` | Stufe von, Stufe bis                            | 1–9; nur eine Angabe = genau diese Stufe; keine = 1–9  |
| `status`, `audience`   | Zielgruppe                                      | optional; sonst `defaultStatus` bzw. „alle“            |

Beim Aktualisieren bleiben Slug, Status und Zielgruppe erhalten, sofern die Datei sie nicht ausdrücklich
setzt. Zeilen ohne `externalId` werden immer neu angelegt.

## Offene Punkte

- **Semantische Suche:** Schwelle für Mistral mit echten Daten messen; ab sehr großen Beständen ein
  Vektorindex je Modell (ADR 0016).
- **Anhänge:** Dateien (PDF, Vorlagen zum Download) über die Speicher-Abstraktion des Kerns.
- **Versionierung:** Änderungsverlauf und Wiederherstellen von Artikeln.
- **Import:** echtes Exportformat der Gründerplattform abbilden, Bilder/Anhänge übernehmen, mehrere
  Readiness-Verknüpfungen je Zeile.
- Schlagwort-Übersicht, „Ohne Kategorie“-Filter, Sortierung der Liste.
