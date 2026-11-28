# ADR 0018: Team-Opt-in bindet das Beratungsteam nur bei externen Modellen

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 5)
- **Ändert:** ADR 0006 (KI-Provider, Datenklassen, Opt-in und Audit) – entscheidet O4

## Kontext

Seit Session 1 sind Teamdaten für den Assistenten Opt-in: Ohne Freigabe eines Bereichs (Reifegrad,
Aufgaben, Schutzrechte, Beratungsgespräche) verarbeitet kein Modell diese Daten – auch nicht im Auftrag
von Berater:innen. Das Team-Briefing (H7) und die KI-Vorschläge zum Reifegrad waren damit für Teams
ohne Freigabe wertlos, obwohl das Beratungsteam dieselben Daten ohnehin sehen darf. Offen war, ob das
Opt-in auch für das Beratungsteam gelten soll (O4). Entschieden in Session 5: **nur bei externen
Modellen**.

## Entscheidung

- Das Opt-in schützt davor, dass Teamdaten die Infrastruktur des Betreibers verlassen. Läuft das Modell
  dort (`external: false`, also lokale Modelle und das Demo-Modell) und handelt der Aufruf für das
  Beratungsteam (Rollen `admin`, `advisor`), gilt das Opt-in nicht. Externe Modelle (Claude, Mistral)
  erhalten Teamdaten weiterhin nur mit Freigabe des Teams.
- Für Gründer:innen ändert sich nichts: Ihre eigene Wahl gilt immer.
- Die **Datenklassen-Matrix** der Organisation gilt in jedem Fall; sie kann einem lokalen Modell also
  weiterhin Klassen vorenthalten.
- Entschieden wird an einer Stelle: `waivesConsent(provider, role)` in
  `layers/assistant/shared/data-policy.ts`, angewendet von `runAi`. Module tun dafür nichts.
- **Nachvollziehbar:** Das KI-Audit-Log vermerkt jede Anfrage, die Teamdaten ohne Freigabe verwendet hat
  (`consent_waived`, Hinweis „ohne Team-Freigabe“). Das Briefing nennt die Bereiche, die es ohne
  Freigabe verwendet hat; Teams lesen auf ihrer Freigabeseite, dass die Beratung lokale Modelle auch
  ohne Freigabe nutzen darf.

## Alternativen

- **Opt-in gilt immer (bisher):** strengster Schutz, aber das Beratungsteam kann die KI für Teams ohne
  Freigabe nicht nutzen, obwohl die Daten die Plattform nie verlassen.
- **Opt-in gilt nie für das Beratungsteam:** einfacher, gäbe aber Teamdaten ohne Zustimmung an externe
  Anbieter, sobald die Organisation die Datenklasse freigibt.
- **Eigener Schalter je Organisation:** flexibler, aber eine weitere Einstellung mit Datenschutzfolgen;
  erst bei Bedarf.

## Konsequenzen

- Das Briefing und die KI-Vorschläge funktionieren mit lokalen Modellen für alle Teams.
- Tests, die das Opt-in für Berater:innen prüfen, verwenden einen externen Test-Anbieter und geben der
  Organisation die Datenklasse frei (`layers/assistant/tests/integration/matrix-fixture.ts`).
- Wechselt eine Organisation vom lokalen zu einem externen Modell, greift das Opt-in automatisch wieder.
