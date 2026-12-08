# ADR 0026: Geteilte Unterhaltungen mit dem Assistenten

- **Status:** angenommen
- **Datum:** 2026-12-08 (Session 9)
- **Bezug:** H18, ADR 0017 (Pseudonymisierung), ADR 0018 (Team-Opt-in)

## Kontext

Unterhaltungen mit dem KI-Assistenten waren bisher privat. Im ersten Feedback wünschten sich Teams
und Beratung, eine Unterhaltung weiterzugeben – etwa eine Recherche zu Förderprogrammen an das
eigene Team oder eine Vorbereitung an die Kolleg:innen im Beratungsteam (H18). Die Bedingung aus der
Story: nur lesend, widerrufbar und nur in dem Kreis, der die verwendeten Daten ohnehin sehen darf.

Das ist nicht trivial, weil der Assistent seine Antworten aus Daten mit unterschiedlicher
Sichtbarkeit baut. Eine Beraterin sieht interne Notizen der Beratung, Wissensartikel „nur für das
Beratungsteam“ und die Fremdbewertung vor der Freigabe; zitiert eine Antwort daraus, darf das
Gründungsteam diese Antwort nicht lesen.

Zwei Modelle standen zur Wahl:

1. **Momentaufnahme:** Beim Teilen wird der aktuelle Stand eingefroren; spätere Fragen bleiben privat.
2. **Freigabe am Objekt:** Die Freigabe hängt an der Unterhaltung; Empfänger:innen lesen sie, wie sie
   weiterwächst.

Der Product Owner hat sich für (2) entschieden: Geteilt wird die Unterhaltung, nicht ein Zustand.

## Entscheidung

- **Freigabe je Unterhaltung und Kreis** in `ai_conversation_share` (`audience` = `team` oder
  `advisory`, je Unterhaltung höchstens einmal). `team` heißt: die Gründer:innen des Teams, auf das
  sich die Unterhaltung bezieht (nur mit Teambezug möglich). `advisory` heißt: alle Berater:innen und
  Admins der Organisation. Nur die Person, die die Unterhaltung führt, teilt, schreibt weiter und
  widerruft; Empfänger:innen lesen nur. Teilen und Widerrufen stehen im Protokoll
  (`assistant.conversation.shared`/`unshared`).
- **Sichtbarkeit je Kontextangabe:** Jede Angabe, die an das Modell geht (`ContextItem`), trägt
  `visibleTo` – die Kreise, die sie ohnehin sehen dürfen. Quellen deklarieren das bei
  `registerAiContextSource` und `registerAiSearchSource` (Pflichtfeld) und können es je Angabe
  verfeinern (Aufgabe nur für die Beratung, Termin nicht für das Team freigegeben, Fremdbewertung vor
  der Freigabe, News-Meldung nicht an das Team weitergeleitet, Wissensartikel nur für die Beratung).
  Fehlt die Angabe, gilt sie für niemanden außer der fragenden Person (fail closed).
- **Jede Antwort merkt sich ihren Kreis:** `meta.visibleTo` ist die Schnittmenge über alle
  gesendeten Angaben. Teilen mit einem Kreis geht nur, wenn jede bisherige Antwort ihn enthält
  (sonst 409 `conversation_not_shareable`, im Dialog als deaktivierte Option mit Begründung).
- **Solange geteilt ist,** verwendet der Assistent für neue Antworten nur Angaben, die alle
  Empfängerkreise sehen dürfen. Fehlt dadurch etwas, steht `limitedByShare` an der Antwort, und die
  Oberfläche sagt das dazu. So bleibt die Freigabe am Objekt sicher, ohne dass die Person bei jeder
  Frage neu entscheiden muss.
- **Antworten von vor H18** haben kein `visibleTo`. Sie gelten als nur für die Seite der fragenden
  Person sichtbar: Bei Gründer:innen für Team und Beratung (sie sehen nichts, was die Beratung nicht
  sieht), bei Beratung und Admins nur für das Beratungsteam (`legacyAudiences`).
- Geteilte Unterhaltungen bleiben Daten der Person, die sie führt (Datenauskunft mit Spalte
  „Geteilt mit“). Die Freigabe endet mit der Unterhaltung, dem Team oder dem Widerruf.

## Alternativen

- **Momentaufnahme** (siehe oben): einfacher zu prüfen, aber nicht gewünscht – Teams wollten
  gemeinsam an einer Recherche weiterlesen.
- **Prüfung erst beim Lesen** (Empfänger:innen sehen nur die Antworten, die sie sehen dürfen): Lücken
  in einer Unterhaltung sind schwer zu verstehen, und die Fragen selbst verraten oft schon den
  Inhalt. Verworfen.
- **Empfänger:innen dürfen mitschreiben:** Dann liefe ein Modellaufruf im Namen einer Person mit dem
  Verlauf einer anderen – Audit, Opt-in und Pseudonymisierung hängen aber an der fragenden Person.
  Verworfen; wer weiterfragen will, beginnt eine eigene Unterhaltung.
- **Freigabe für einzelne Personen:** Die Story nennt nur Team und Beratungsteam; Einzelfreigaben
  bräuchten eine Personenauswahl und Löschregeln je Person. Bei Bedarf später.

## Konsequenzen

- Neue Kontext- und Suchquellen müssen `visibleTo` angeben; der Typ erzwingt das. Wer Daten mit
  feinerer Sichtbarkeit liefert, setzt `visibleTo` je Angabe.
- Eine geteilte Unterhaltung kann knappere Antworten bekommen als eine private. Das ist sichtbar
  („Einige Angaben hat der Assistent weggelassen, weil die Unterhaltung geteilt ist.“); wer alles braucht, widerruft die
  Freigabe oder beginnt eine neue Unterhaltung.
- Empfänger:innen sehen neue Antworten erst beim erneuten Öffnen (kein Echtzeit-Abgleich).
