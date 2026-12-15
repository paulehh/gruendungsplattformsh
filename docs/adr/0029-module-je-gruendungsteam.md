# ADR 0029: Module je Gründungsteam über die Policy

- **Status:** angenommen
- **Datum:** 2026-12-15 (Session 9)
- **Bezug:** M15, ADR 0018 (Team-Opt-in), ADR 0026 (geteilte Unterhaltungen)

## Kontext

Module ließen sich bisher nur für die ganze Organisation ein- und ausschalten. Im zweiten Feedback
(14.12.2026) wünschte sich die Beratung, Gründungsteams nicht von Anfang an mit allen Werkzeugen zu
überfrachten: Ein neues Team startet mit der Basis – Start, Aufgaben, Kalender, Reifegrad,
Wissensdatenbank –, Canvas, Kontakte, Finanzen, Schutzrechte, KI-Assistent und News kommen dazu, wenn
das Team so weit ist. Die Beratung sieht weiter alles.

Vom Product Owner entschieden: Admins **und** Berater:innen schalten frei (nicht nur Admins wie in der
Story), die Schalter stehen auf der Teamseite und unter Admin › Module, und **auch bestehende Teams**
starten nach dem Einspielen mit der Basis.

Schwierig ist nicht der Schalter, sondern die Durchsetzung: Gründer:innen können mehreren Teams
angehören, und jedes Modul prüft Rechte an vielen Stellen (Handler, Listen, Seiten, Reiter, Widgets,
WebSocket, Export, KI-Kontext, Kalenderquellen).

## Entscheidung

- **Moduldefinition:** `teamToggleable: true` markiert ein Modul, das je Team freigeschaltet wird
  (heute `canvas`, `leads`, `finance`, `ip`, `assistant`, `news`). Es muss auch je Organisation
  abschaltbar sein; der Schalter der Organisation geht vor.
- **Daten:** Tabelle `team_module` (Kern) mit einer Zeile je freigeschaltetem Paar (Team, Modul) –
  keine Zeile heißt „aus“. Neue und bestehende Teams starten deshalb ohne Datenmigration mit der
  Basis. Löschweg `team`; Ausschalten löscht die Zeile.
- **Durchsetzung in der Policy:** Der `Actor` von Gründer:innen trägt `moduleTeamIds` – je
  Team-Modul die eigenen Teams, die es haben. Die Policy leitet das Modul einer Aktion aus ihrem
  Präfix ab (`<modul>.<entität>.<verb>`, von `defineModule` erzwungen) und lässt Team-Rechte nur für
  diese Teams gelten (`can`, `canAccess`, `teamScope`). Hat keines der eigenen Teams das Modul,
  fehlt es in `enabledModules` – Navigation, Seiten (`definePageMeta`), Handler (`defineApiHandler`)
  und Widgets blenden es aus. Alle bestehenden Prüfungen in den Modulen greifen so ohne Änderung,
  im Browser wie auf dem Server (die Sitzung liefert `moduleTeamIds` mit).
- **Beratung sieht alles:** Admins und Berater:innen bekommen kein `moduleTeamIds`. Auf der Teamseite
  sagt ein Hinweis über einem Reiter, wenn das Team den Bereich nicht sieht.
- **Wo die Policy nicht hinreicht,** prüft `teamIdsWithModule(tx, modul, teamIds)` direkt:
  - Fristen-Erinnerungen (Job ohne Kontext der Empfänger:innen) gehen an die Mitglieder eines Teams
    nur, wenn es Schutzrechte hat; die betreuende Beratung bekommt sie immer.
  - **KI-Opt-in:** Die Freigabe eines Teams ohne Assistent gilt als nicht erteilt – in `runAi` und in
    allen Anzeigen der Freigabe. Ein Team, das den Assistenten nicht sieht, kann seine Freigabe weder
    prüfen noch widerrufen; sie darf dann nicht wirken. Schaltet die Beratung den Assistenten wieder
    frei, gilt die gespeicherte Freigabe wieder – das Team sieht sie dann auch wieder.
  - Gründer:innen führen Unterhaltungen nur zu Teams mit Assistent und lesen nur an solche Teams
    geteilte Unterhaltungen.
- **Recht und Protokoll:** `core.teamModule.manage` (Admins und Berater:innen). Jede echte Änderung
  steht im Protokoll (`core.team.module_enabled`/`disabled` mit Modul; „für alle Teams“ als ein
  Eintrag `…_enabled_all`/`…_disabled_all` mit der Zahl der Teams). „Für alle Teams“ betrifft nur
  Teams, die nicht archiviert sind.

## Alternativen

- **Prüfung in jedem Modul** (`ctx.isTeamModuleEnabled(teamId)` vor jedem Zugriff): Dutzende Stellen
  in sechs Modulen, leicht zu vergessen, und die Oberfläche hätte eine zweite Logik gebraucht.
  Verworfen zugunsten der einen Policy-Schicht.
- **Eigene Rechte je Team und Modul** (z. B. `canvas.board.read` nur mit Team-Freischaltung als neue
  Reichweite): hätte jede Regel in jedem Modul geändert und die Rechte-Matrix unlesbar gemacht.
- **Zeile mit `enabled` und Voreinstellung je Modul:** erlaubt „an“ als Standard für neue Teams,
  bräuchte aber eine Datenmigration für bestehende Teams und eine Regel für neue Module. Bei Bedarf
  (z. B. „Standard für neue Teams“ je Organisation) später.
- **Opt-in beim Ausschalten löschen:** Hätte die Entscheidung des Teams endgültig verworfen, obwohl
  nur die Beratung den Assistenten vorübergehend ausgeschaltet hat. „Gilt als nicht erteilt“ ist
  ebenso sicher und umkehrbar.

## Konsequenzen

- Bestehende Organisationen: Nach dem Einspielen sehen Gründer:innen nur noch die Basis, bis die
  Beratung Module freischaltet (Admin › Module → „Für alle Teams freischalten“ stellt den alten
  Zustand mit einem Klick wieder her). Daten bleiben erhalten.
- Team-Rechte für Gründer:innen in einem Team-Modul müssen Team-Reichweite haben, damit der Schalter
  je Team wirkt. Rechte mit Reichweite Organisation (heute nur Chat und Teilen im Assistenten) gelten,
  sobald eines der eigenen Teams das Modul hat; Teamdaten schützt dort das Opt-in.
- Ein neues Modul mit `teamToggleable` ist für alle Teams zunächst aus.
- Seiten, die die eigenen Teams aus der Sitzung lesen, verwenden `teamsWithModule(modul)` statt
  `session.teams` (Kontakte, Finanzen, Schutzrechte, News).
