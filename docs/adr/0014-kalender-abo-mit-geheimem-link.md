# ADR 0014: Kalender-Abo mit geheimem Link

- **Status:** angenommen
- **Datum:** 2026-11-28 (Session 3)

## Kontext

Beratung und Teams wollen Termine und Fristen in ihrem Kalenderprogramm sehen (B6). Kalender-Apps
rufen eine URL regelmäßig ab, ohne Sitzung und ohne Anmeldung. Der Feed darf nicht mehr zeigen als die
Person in der Plattform sieht, muss sich widerrufen lassen und darf keine Rückschlüsse auf andere
Organisationen erlauben.

## Entscheidung

- **Ein Link je Person und Organisation** (`crm_calendar_feed`): 32 Byte Zufall (Base64URL) im Pfad
  `/api/crm/feed/<token>.ics`. Gespeichert wird nur der SHA-256-Hash; der Link wird einmal angezeigt.
  Neu erstellen ersetzt den alten Link, Löschen beendet das Abo; beides steht im Protokoll.
- **Nachschlagen ohne Mandantenkontext** über eine zweite, enge RLS-Policy
  (`crm_calendar_feed_token_lookup`): Sie gibt nur die Zeile frei, deren Hash in
  `app.feed_token_hash` steht. Danach wird der Kontext der Person wie bei einer Anmeldung aufgebaut
  (`buildContext` mit der Organisation des Feeds); eine deaktivierte Mitgliedschaft, ein fehlendes Recht
  `crm.calendar.subscribe` oder ein falsches Format ergeben immer 404.
- **Inhalt mit den Rechten der Person:** Termine (Titel, Zeit, Ort, Team – keine Beschreibungen) und
  die Einträge aller Kalenderquellen (ADR 0013), 90 Tage zurück bis 400 Tage voraus. Der Feed wird bei
  jedem Abruf neu erzeugt.
- **Antwort:** `text/calendar`, `Cache-Control: private, max-age=300`, `Referrer-Policy: no-referrer`,
  Rate-Limit je Adresse; der letzte Abruf wird höchstens stündlich gespeichert.
- Die Oberfläche weist darauf hin, den Link wie ein Passwort zu behandeln und dass Online-Kalender die
  Daten verarbeiten (offene Frage O11).

## Alternativen

- Abruf mit Benutzername und Passwort (Basic Auth): viele Kalender-Apps unterstützen es schlecht, und
  das Passwort läge in der App.
- CalDAV-Server: deutlich mehr Aufwand, Schreibzugriff wird nicht gebraucht.
- Feed je Team statt je Person: würde Rechte innerhalb des Teams nicht abbilden.

## Konsequenzen

- Wer den Link kennt, sieht die Termine bis zum Widerruf – wie bei jedem Kalender-Abo.
- Das Rate-Limit liegt im Speicher der Instanz (M2).
- Der Feed ist ein Beispiel für öffentliche Endpunkte im Kern-Wrapper `definePublicHandler`.
