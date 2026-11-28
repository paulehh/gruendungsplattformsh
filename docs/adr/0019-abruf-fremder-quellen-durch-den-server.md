# ADR 0019: Abruf fremder Quellen durch den Server (News)

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 5)
- **Ergänzt:** ADR 0009 (Sicherheit im Browser), ADR 0012 (Hintergrundjobs)

## Kontext

Das Modul `news` (H9) soll neue Förderprogramme, Wettbewerbe und Fristen aus Quellen sammeln, die das
Beratungsteam selbst einträgt: RSS- und Atom-Feeds oder Webseiten ohne Feed. Damit holt die Plattform
zum ersten Mal Inhalte von Adressen, die Nutzer:innen bestimmen. Das birgt drei Risiken:

1. **SSRF:** Eine eingetragene Adresse zeigt auf das interne Netz des Betreibers (Datenbank,
   Metadaten-Dienste, Router) – direkt, über DNS oder über eine Weiterleitung.
2. **Ressourcen:** riesige oder endlose Antworten, sehr langsame Server, XML-Bomben.
3. **Datenschutz und Urheberrecht:** Der Browser darf weiterhin keine fremden Server kontaktieren
   (ADR 0009); fremde Texte sollen nicht vollständig gespeichert werden.

## Entscheidung

- **Nur der Server ruft ab**, als Hintergrundjob (`news.fetch` je Organisation, `stately`, alle sechs
  Stunden und auf Knopfdruck). Der Browser lädt nie etwas von einer Quelle; Links öffnen nur auf
  Klick, ohne Referrer.
- **Ein eigener Abrufer** (`layers/news/server/services/fetcher.ts`) auf `node:http`/`node:https`:
  - nur `https:`; Ports 443 bzw. die in der Adresse genannten,
  - **jede aufgelöste Adresse wird geprüft, bevor die Verbindung steht** (eigene `lookup`-Funktion,
    damit greift die Prüfung auch bei DNS-Rebinding): Loopback, private Netze, Link-Local, CGNAT,
    Multicast, Dokumentations- und reservierte Bereiche sind gesperrt – IPv4 und IPv6, auch
    eingebettetes IPv4,
  - Weiterleitungen höchstens drei, jede wird wie die erste geprüft,
  - Zeitlimit 15 Sekunden, Antwort höchstens 2 MB (auch nach dem Entpacken), nur Text-, XML- und
    HTML-Typen,
  - neutraler `User-Agent` ohne Kontaktdaten; bedingte Anfragen (`ETag`, `Last-Modified`).
- **Ausnahmen nur durch den Betrieb:** `NEWS_FETCH_PRIVATE_HOSTS` nennt Hosts, die im internen Netz
  liegen dürfen und auch per `http:` erreichbar sind (Intranet der Hochschule, Tests). `NEWS_FETCH_ENABLED=false`
  schaltet jeden Abruf ab (Netze ohne Ausgang).
- **XML** wird mit `fast-xml-parser` gelesen; Dokumente mit eigenen Entitäten (`<!ENTITY`) werden
  abgelehnt, bevor der Parser sie sieht.
- **Webseiten ohne Feed:** Beim ersten Abruf merkt sich die Plattform alle Links der Seite, danach wird
  jeder neue Link eine Meldung. Ein optionaler Adressfilter grenzt auf einen Bereich der Seite ein.
- **Gespeichert werden nur Titel, Link, ein kurzer Auszug (höchstens 500 Zeichen) und die
  Zusammenfassung.** Den Text der verlinkten Seite liest der Abruf nur für Zusammenfassung und
  Fristvorschlag; er wird nicht gespeichert.
- **Zusammenfassung über `runAi`** mit Datenklasse `knowledge` (öffentliche Information), im Namen der
  Person, die die Quelle angelegt hat – solange sie die Meldungen noch kuratieren darf. Sonst bleibt die
  Meldung ohne Zusammenfassung und kann von Hand zusammengefasst werden. Die **Frist** schlägt eine
  Regel vor (Datum nach „Frist“, „Einreichung“, „bis zum“ …), nicht das Modell – erklärbar und testbar.

## Alternativen

- **Allowlist von Domains durch den Betrieb:** am sichersten, aber jede neue Quelle bräuchte den
  Betrieb; die Sperre interner Adressen schützt vor dem eigentlichen Risiko.
- **`fetch` mit Prüfung vor dem Aufruf:** prüft die Adresse, nicht die Verbindung – DNS-Rebinding und
  Weiterleitungen würden die Prüfung umgehen.
- **Proxy für ausgehende Anfragen:** in vielen Hochschulnetzen üblich; mit der eigenen
  Adressprüfung nicht ohne Weiteres verträglich. Erst bei Bedarf (offener Punkt).
- **Volltext der Meldungen speichern:** bessere Suche, aber urheberrechtlich heikel und nicht nötig.

## Konsequenzen

- Neue Abhängigkeit `fast-xml-parser` (ohne native Teile).
- Ausgehende Verbindungen braucht die Plattform nur für News und externe KI-Anbieter; der Betrieb kann
  News getrennt abschalten.
- Ein Proxy für ausgehende Anfragen wird noch nicht unterstützt.
