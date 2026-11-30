# Modul `news` – News und Förderprogramme

**Status:** aktiv seit Session 5 (H9).

Neue Förderprogramme, Wettbewerbe und Ausschreibungen aus Quellen, die das Beratungsteam pflegt:
abgerufen vom Server, vom Assistenten zusammengefasst, kuratiert und an passende Gründungsteams
weitergeleitet. Datenklasse `knowledge` (öffentliche Information).

## Ablauf

1. **Quellen** (`/news/quellen`): Feed (RSS 2.0, RSS 1.0, Atom) oder Webseite ohne Feed. Bei Webseiten
   merkt sich der erste Abruf alle Links (optional nur solche mit einem Text in der Adresse); jeder
   später hinzukommende Link wird eine Meldung.
2. **Abruf** als Hintergrundjob (ADR 0019): `news.schedule` (6:15, 12:15, 18:15 Uhr) stellt je
   Organisation einen Lauf `news.fetch` ein (`stately`, ein Lauf je Organisation); „Jetzt abrufen“ und
   eine neue Quelle tun dasselbe. Feed-Einträge älter als 90 Tage werden nicht übernommen; bedingte
   Anfragen (`ETag`, `Last-Modified`) sparen unveränderte Feeds.
3. **Frist** schlägt eine Regel aus Titel und Text vor (`shared/deadline.ts`).
4. **Zusammenfassung** über `runAi` im Namen der Person, die die Quelle angelegt hat (höchstens zehn
   je Lauf, Meldungen der letzten sieben Tage). Gelesen wird der Auszug des Feeds und der Text der
   verlinkten Seite; gespeichert wird nur die Zusammenfassung. Ein Versuch wird vermerkt, damit
   eine fehlschlagende Meldung nicht bei jedem Lauf wiederholt wird – „Zusammenfassen“ geht immer.
5. **Kuratieren** (`/news`, Reiter Neu/Übernommen/Verworfen): übernehmen, verwerfen,
   wiederherstellen, bearbeiten, löschen; Meldungen ohne Quelle lassen sich von Hand erfassen.
6. **Weiterleiten** an Teams mit Hinweis; übernimmt die Meldung. Teams sehen ihre Förderhinweise auf
   der Startseite (Widget) und unter `/news`; das Beratungsteam im Reiter „Förderhinweise“ der
   Teamseite.
7. **KI-Assistent** (H16): `newsAiSearchSource` (`server/services/ai-search.ts`) bietet übernommene
   Meldungen mit laufender oder ohne Frist dem Chat an – Volltextsuche über Titel, Zusammenfassung und
   Auszug. Das Beratungsteam findet alle, Gründer:innen nur die an ihr Team weitergeleiteten (wie unter
   `/news`). Zitiert als „Förderhinweis: …“ mit Frist, verlinkt auf die Ausschreibung.
8. **Kalender:** Fristen übernommener Meldungen (Beratung) bzw. weitergeleiteter Meldungen (Team) über
   `registerCalendarSource` – damit auch im iCal-Abo und im Wochenüberblick.

## Rechte

| Aktion               | Bedeutung                                                      | Regel                      |
| -------------------- | -------------------------------------------------------------- | -------------------------- |
| `news.item.read`     | Meldungen und Quellen ansehen                                  | `rules.advisorsOnly`       |
| `news.item.manage`   | Kuratieren, bearbeiten, zusammenfassen, erfassen, weiterleiten | `rules.advisorsOnly`       |
| `news.source.manage` | Quellen anlegen, ändern, löschen, Abruf starten (Protokoll)    | `rules.advisorsOnly`       |
| `news.share.read`    | Weitergeleitete Förderhinweise ansehen                         | `rules.advisorsAndOwnTeam` |

## Datenmodell

```mermaid
erDiagram
  NEWS_SOURCE ||--o{ NEWS_ITEM : liefert
  NEWS_ITEM ||--o{ NEWS_SHARE : "weitergeleitet an"
  TEAM ||--o{ NEWS_SHARE : erhält
  NEWS_SOURCE { text name text url enum kind text link_filter boolean active text etag text_array known_links text last_status }
  NEWS_ITEM { text title text url text excerpt text summary timestamptz summarized_at date deadline enum status }
  NEWS_SHARE { text note timestamptz shared_at }
```

- `news_item.url` ist je Organisation eindeutig (ohne Tracking-Parameter und Anker) – derselbe Aufruf
  aus zwei Quellen wird eine Meldung.
- Wird eine Quelle gelöscht, verschwinden ihre neuen und verworfenen Meldungen; übernommene bleiben
  (ohne Quelle), damit Förderhinweise der Teams nicht verloren gehen.

## Wo was liegt

| Thema                                              | Datei                                                          |
| -------------------------------------------------- | -------------------------------------------------------------- |
| Abrufer mit SSRF-Schutz, Größen- und Zeitlimit     | `server/services/fetcher.ts`                                   |
| Gesperrte Adressbereiche (IPv4, IPv6, eingebettet) | `server/services/addresses.ts`                                 |
| Feeds lesen (RSS 2.0, RSS 1.0, Atom)               | `server/services/feed.ts`                                      |
| Text und Links aus HTML                            | `server/services/html.ts`                                      |
| Fristvorschlag                                     | `shared/deadline.ts`                                           |
| Abruf-Lauf (Job)                                   | `server/services/fetch-run.ts`                                 |
| Zusammenfassung über `runAi`, Prompt               | `server/services/summary.ts`, `server/prompts/news-summary.ts` |
| Kalenderquelle                                     | `server/services/integrations.ts`                              |

## Betrieb

- `NEWS_FETCH_ENABLED=false` schaltet jeden Abruf ab (Netze ohne Ausgang).
- `NEWS_FETCH_PRIVATE_HOSTS` nennt Hosts im internen Netz, die abgerufen werden dürfen (auch per
  `http:`), z. B. das Intranet der Hochschule. Der Browser-Test nutzt `127.0.0.1`.

## Offene Punkte

- Proxy für ausgehende Anfragen (in Hochschulnetzen üblich) wird noch nicht unterstützt.
- Keine E-Mail an das Team beim Weiterleiten (hängt an E6, Mail-Einstellungen je Person).
- Kontextquelle für den Assistenten („Welche Programme hat uns die Beratung empfohlen?“) fehlt.
- Passende Teams schlägt die Plattform noch nicht vor (z. B. nach Phase oder Reifegrad).
