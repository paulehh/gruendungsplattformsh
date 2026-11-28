# ADR 0017: Pseudonymisierung vor externen KI-Aufrufen

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 4)
- **Ergänzt:** ADR 0006 (KI-Provider und Datenklassen), ADR 0015 (zulässige Anbieter)

## Kontext

Die Datenklassen-Matrix entscheidet, _welche_ Daten ein Modell erhält. Was durchgelassen wird, enthält
trotzdem oft Personendaten: Namen in Notizen und Aufgaben, E-Mail-Adressen und Telefonnummern in
Gesprächsanfragen, Namen in der Frage selbst. Für externe Anbieter (Claude, Mistral) ist jede
übermittelte Personenangabe ein Fall für den Auftragsverarbeitungsvertrag. Viele Antworten kommen ohne
die echten Namen aus, solange das Modell erkennt, dass von derselben Person die Rede ist (H10).

## Entscheidung

- **Wo:** in den beiden Toren `runAi` und `runEmbedding` (Layer `assistant`), nicht in den Modulen.
  Jede neue Kontextquelle ist damit automatisch abgedeckt.
- **Wann:** nur bei Anbietern mit `external: true`. Lokale Modelle verlassen die Plattform nicht und
  erhalten den Originaltext; so bleiben ihre Antworten am genauesten.
- **Was:**
  - Namen aller Personen mit einer Mitgliedschaft in der Organisation (auch inaktiv): voller Name und
    jeder Namensteil ab drei Zeichen, nur als ganzes Wort, auch mit Genitiv-„s“ → `[Person N]`.
  - E-Mail-Adressen → `[E-Mail N]`, Telefonnummern (`+49 …` oder führende 0, mindestens sieben
    Ziffern) → `[Telefon N]`. Datumsangaben, Preise und Postleitzahlen bleiben.
  - Derselbe Wert bekommt im selben Aufruf denselben Platzhalter; Platzhalter werden in der Reihenfolge
    ihres Auftretens nummeriert und verraten keine IDs.
- **Rückabbildung nur lokal:** Die Zuordnung existiert nur im Speicher des einen Aufrufs. Die Antwort
  wird vor dem Speichern und vor der Anzeige zurückübersetzt (zur längsten gesehenen Namensform). Beim
  Streaming hält die Plattform ein offenes `[` höchstens 16 Zeichen zurück, bis der Platzhalter
  vollständig ist. Unbekannte Platzhalter bleiben stehen.
- **Hinweis an das Modell:** Wurden Platzhalter gesetzt, ergänzt `runAi` den Systemprompt um die Bitte,
  sie unverändert zu übernehmen.
- **Standard an, abschaltbar:** `ai_settings.pseudonymize` (Standard `true`), umschaltbar unter
  „KI-Einstellungen“ mit Audit-Eintrag. Jeder KI-Audit-Eintrag vermerkt `pseudonymized`.
- **Embeddings:** Bei externen Verfahren werden auch die Texte für Vektoren pseudonymisiert. Die Vektoren
  verlieren damit die Namen; die Suche nach einem Namen findet den Artikel weiter über den Volltext.

## Alternativen

- **Erkennung von Namen per NER-Modell:** fände auch Personen ohne Konto, braucht aber ein weiteres
  Modell auf dem Server (lokal) und liefert unscharfe Treffer. Für später denkbar, wenn ein lokales
  Modell ohnehin läuft.
- **Pseudonymisierung in jeder Kontextquelle:** vergisst man bei der nächsten Quelle, und die Frage der
  Person bliebe ungeschützt.
- **Dauerhafte Pseudonyme je Person (in der Datenbank):** würden über Aufrufe hinweg verknüpfbar und
  bräuchten eine eigene Löschlogik. Pro Aufruf neu nummerieren reicht, weil der Kontext jedes Mal neu
  gesendet wird.
- **Standard aus:** würde die Schutzwirkung von der Aufmerksamkeit der Administration abhängig machen.

## Konsequenzen

- Pseudonymisierung ist ein zusätzlicher Schutz, kein Ersatz für Matrix und Opt-in: Namen von Personen
  ohne Konto (z. B. Mentor:innen in einer Notiz), Firmen- und Projektnamen sowie Adressen werden nicht
  erkannt. Die Oberfläche spricht deshalb von „Namen und Kontaktdaten“, nicht von Anonymisierung.
- Ein Name, der zugleich ein gewöhnliches Wort ist („Koch“), wird selten auch als Wort ersetzt und in der
  Antwort wiederhergestellt – ohne Folgen für den Inhalt.
- Jeder externe Aufruf lädt die Personen der Organisation (eine Abfrage mit Organisationsfilter); bei
  großen Organisationen ist das eine Liste mit wenigen Tausend Einträgen und unkritisch.
- Schreibt das Modell einen Platzhalter um (z. B. ohne Klammern), bleibt er so stehen und wird nicht
  zurückübersetzt.
