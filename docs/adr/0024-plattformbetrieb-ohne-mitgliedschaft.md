# ADR 0024: Plattformbetrieb (Super-Admin) ohne Mitgliedschaft und ohne Einblick in Inhalte

- **Status:** angenommen
- **Datum:** 2026-11-29 (Session 8)
- **Ergänzt:** ADR 0003 (Row-Level-Security), ADR 0013 (Erweiterungspunkte), ADR 0023 (Personen
  entfernen)

## Kontext

I8 verlangt eine Rolle über allen Organisationen, deren Zugriffe protokolliert werden. Bisher
entstanden Organisationen nur im Seed – eine neue Installation hatte keinen Weg, die erste
Organisation anzulegen. Gleichzeitig ist die Mandantentrennung die wichtigste Zusage der Plattform:
Die Laufzeitrolle sieht per RLS immer nur eine Organisation, und Hochschulen erwarten, dass auch der
Betrieb nicht in Beratungsinhalte schaut.

## Entscheidung

- **Betreiber:innen sind Personen in `platform_operator` (Kern).** Vergeben und entziehen nur auf
  dem Server als Datenbank-Owner (`pnpm platform:operator add|remove|list`). Die Laufzeitrolle liest
  per RLS nur die eigene Zeile und darf die Tabelle nicht schreiben (keine Policy, zusätzlich
  `revoke`). Ein Fehler in der Anwendung kann so niemanden zur Betreiber:in machen.
- **Zwei-Faktor-Anmeldung ist Pflicht** (I5). Ohne sie antwortet die Plattform-API mit
  `platform_two_factor_required`; die Seite zeigt nur die Einrichtung. Nicht-Betreiber:innen
  bekommen 404 – den Bereich gibt es für sie nicht.
- **Keine Mitgliedschaft nötig, keine Rolle in Organisationen.** Betreiber:innen ohne Mitgliedschaft
  landen nach der Anmeldung auf `/plattform` (`no_membership` mit `platform: true`). Sie werden nicht
  Mitglied der Organisationen, die sie verwalten, und sehen deren Inhalte nicht.
- **Was sie sehen:** Die Liste aller Organisationen liefert die SECURITY-DEFINER-Funktion
  `app_platform_organizations()` – nur Name, Kennung, Anlagedatum und Anzahlen (Personen, Admins,
  Teams, offene Admin-Einladungen), und nur, wenn `app.user_id` eine Betreiber:in ist.
- **Was sie tun:** anlegen (mit Einladung der ersten Administrator:in), umbenennen, Admins einladen
  (z. B. wenn die letzte gegangen ist), löschen. Jede Aktion öffnet die Mandanten-Transaktion genau
  der betroffenen Organisation (`withTenant` mit der Betreiber:in als Person); RLS bleibt aktiv.
- **Doppeltes Protokoll:** Jede Aktion steht im Protokoll der Organisation (`platform.*`, für deren
  Admins sichtbar) und im plattformweiten `platform_audit_log`, das das Löschen einer Organisation
  überdauert (Kennungen und Anzahlen, keine Namen, ohne RLS wie `backup_run`, drei Jahre).
- **Startdaten über einen Erweiterungspunkt:** `registerOrganizationSetup(name, step)` (Kern) – der
  Kern legt Erscheinungsbild und Betreuungsphasen an, Readiness das Standardmodell. Neue Module
  melden ihre Startdaten genauso an. Schlägt ein Schritt fehl, entsteht keine Organisation.
- **Löschen** braucht die Eingabe des Namens. Alle Tabellen hängen per Kaskade an `organization`;
  Dateien liegen unter der Organisations-ID als Präfix und werden nach dem Commit gelöscht; Konten
  ohne andere Organisation werden gelöscht wie in ADR 0023 – Betreiber:innen behalten ihr Konto.

## Alternativen

- **Super-Admin als Rolle in `membership`:** hätte Betreiber:innen zu Mitgliedern jeder Organisation
  gemacht – mit Zugriff auf alle Inhalte über die normale Policy. Verworfen.
- **Liste der Betreiber:innen in einer Umgebungsvariable:** einfach, aber ohne Protokoll und nur mit
  Neustart änderbar. Verworfen.
- **Owner-Verbindung für den Plattformbereich (RLS umgehen):** hätte die wichtigste Schutzschicht für
  einen ganzen Bereich abgeschaltet. Verworfen.
- **„Als Admin anmelden“ (Impersonation) für den Support:** verworfen; stattdessen lädt der Betrieb
  eine Admin ein, die Organisation entscheidet selbst.

## Folgen

- Eine neue Installation braucht `pnpm platform:operator add <email> --create "<Name>"`, danach
  „Passwort vergessen“, Zwei-Faktor-Anmeldung und die erste Organisation unter `/plattform`
  (`docs/betrieb.md`).
- Die Datenauskunft einer Organisation zeigt Plattformaktionen nur, soweit sie diese Organisation
  betreffen. Ob jemand die Plattform betreibt, beantwortet der Betrieb aus der Datenbank.
- Offen: Organisationen vorübergehend sperren; Zwei-Faktor-Pflicht je Organisation.
