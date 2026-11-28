# Modul `news` – News und Förderprogramme

**Status:** in Vorbereitung, eingeplant für Session 4 (siehe `BACKLOG.md`).

Neue Förderprogramme, Wettbewerbe und Fristen aus konfigurierbaren Quellen – zusammengefasst, kuratierbar und an Teams weiterleitbar.

In Session 1 angelegt: Layer, Moduldefinition mit Rechten und Navigation, Seite mit Leerzustand
(`/news`) und der Datenmodell-Entwurf in `server/db/schema.draft.ts`. Es gibt noch keine
Tabellen, keine API und keine Fachlogik.

## Geplanter Umfang

- Quellen verwalten (RSS-Feeds, Webseiten)
- Regelmäßiger Abruf als Hintergrundjob, Zusammenfassung durch den KI-Assistenten mit Link zur Quelle
- Kuratieren: übernehmen, verwerfen, Frist ergänzen
- Weiterleiten an passende Gründungsteams
- Wöchentlicher Digest für das Beratungsteam

## Rechte (bereits registriert)

| Aktion               | Bedeutung                                 | Regel                |
| -------------------- | ----------------------------------------- | -------------------- |
| `news.item.read`     | News und Förderhinweise ansehen           | `rules.advisorsOnly` |
| `news.item.manage`   | News kuratieren und an Teams weiterleiten | `rules.advisorsOnly` |
| `news.source.manage` | Quellen verwalten                         | `rules.advisorsOnly` |

**KI-Datenklasse:** `knowledge` – Kontextquelle für den Assistenten erst mit Team-Opt-in registrieren.

## Datenmodell-Entwurf

```mermaid
erDiagram
  NEWS_SOURCE ||--o{ NEWS_ITEM : liefert
  NEWS_ITEM ||--o{ NEWS_SHARE : "weitergeleitet an"
  TEAM ||--o{ NEWS_SHARE : erhält
  NEWS_SOURCE { text name text url enum kind boolean active }
  NEWS_ITEM { text title text url text summary date deadline enum status }
```

Der Entwurf ist typgeprüft, wird aber nicht migriert: drizzle-kit liest nur `schema.ts`.
Zum Start der Umsetzung `schema.draft.ts` in `schema.ts` umbenennen, `pnpm db:generate` ausführen
und in `module.ts` den Status auf `active` setzen.

## Offene Punkte

- Abruf externer Seiten läuft serverseitig als Job (pg-boss) – niemals im Browser.
- Urheberrecht: nur Zusammenfassung und Link speichern, keine Volltexte.
- Für Teams sichtbar machen: eigene Ansicht „Für Sie ausgewählt“ auf der Startseite.
