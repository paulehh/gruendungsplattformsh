# ADR 0027: Umzug auf einen anderen Server per Komplettsicherung in der Oberfläche

- **Status:** angenommen
- **Datum:** 2026-12-14 (Session 9)
- **Bezug:** M14, ADR 0022 (Sicherungen), ADR 0024 (Plattformbetrieb)

## Kontext

Die Plattform soll auf einen anderen Server mit anderer Domain umziehen (beide mit Dokploy). Konten
echter Nutzer:innen und gepflegte Inhalte müssen erhalten bleiben; niemand soll sich neu registrieren.
Der erste Entwurf – Dump und Volume per SSH und `docker exec` kopieren – war für den Betrieb zu
kompliziert: Wie die Dateien vom alten Server auf den eigenen Rechner kommen, war offen.

## Entscheidung

- **Wartungsmodus** (`platform_state`, eine Zeile für die ganze Plattform): Jeder schreibende
  API-Aufruf außer `/api/auth` und `/api/platform` antwortet 503 `maintenance`, auch WebSockets;
  Hintergrundjobs pausieren. Ein- und Ausschalten steht im Protokoll des Plattformbetriebs.
- **Komplettsicherung als Download** unter `/plattform` (Betreiber:in mit 2FA): `pg_dump` der ganzen
  Datenbank ohne Eigentümer und Rechte plus alle Dateien des Speichers, gzip, verschlüsselt mit einem
  Passwort (scrypt, AES-256-GCM in Blöcken mit Abschlussmarke – Abschneiden, Verändern und falsches
  Passwort fallen auf). Das Formular postet nativ, damit die Datei direkt auf die Platte des Browsers
  strömt. Das App-Image bringt dafür `postgresql-client-17` mit.
- **Import unter `/umzug`** nur, wenn die Installation **keine Konten und keine Organisationen**
  hat **und** der Einmal-Code `MIGRATION_IMPORT_TOKEN` gesetzt ist und mitgeschickt wird; sonst gibt
  es den Endpunkt nicht (404). Die Datenbank wird in **einer Transaktion** ersetzt, danach laufen die
  Migrationen dieses Servers (neuere Stände, Rolle `gp_app` mit ihrem Passwort, Rechte), dann werden
  die Dateien geschrieben. Der Wartungsmodus ist danach aus. Keine Sitzung nötig – die gibt es auf
  dem neuen Server noch nicht.
- `BETTER_AUTH_SECRET` wird unverändert übernommen (verschlüsselt die 2FA-Schlüssel); alles andere
  (Datenbank-Passwörter, Domain) darf neu sein.

## Alternativen

- **Skripte im Dokploy-Terminal:** schneller gebaut, aber die Datei müsste trotzdem irgendwie vom
  Server geholt werden; fehleranfällig.
- **Server holt direkt vom alten Server** (Adresse + Code): kein Umweg über den eigenen Rechner, aber
  ein öffentlicher Endpunkt, der die ganze Datenbank ausliefert, und ein ausgehender Abruf von
  Personendaten – mehr Angriffsfläche als ein Download durch angemeldete Betreiber:innen.
- **Dokploy-Volume-Backups:** kopieren die laufende Datenbank nicht konsistent und brauchen ein
  S3-Ziel und Handarbeit beim Einspielen.

## Konsequenzen

- Die Komplettsicherung taugt auch als manuelle Sicherung zum Herunterladen – sie ersetzt die
  regelmäßige Sicherung nicht.
- Sehr große Sicherungen hängen an Zeitlimits des Proxys beim Hochladen (Traefik `readTimeout`).
- Format-Version 1 (`manifest.json`); eine neue Version des Formats muss alte Dateien weiter lesen
  oder klar ablehnen (`migration_archive_unsupported`).
