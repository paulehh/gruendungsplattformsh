# Betrieb: Installation, Plattformbetrieb, Sicherung und Wiederherstellung

## Installation auf einem Server

Ein Linux-Server bei einem deutschen Hoster oder in der Hochschule, mit Docker (Compose v2) und git;
Node.js ist auf dem Server nicht nötig. Davor steht **Caddy** als Reverse Proxy: Er holt und
erneuert das HTTPS-Zertifikat (Let's Encrypt) selbst und reicht die Anfragen an die Anwendung
weiter. Von außen erreichbar sind nur die Ports 80 und 443; Anwendung und Datenbank liegen im
internen Docker-Netz (`docker-compose.prod.yml`).

```bash
git clone <repository> /srv/gruendungsplattform && cd /srv/gruendungsplattform
cp .env.production.example .env          # alle CHANGE-ME ausfüllen (openssl rand -hex 32)
chmod 600 .env
install -d -o 1000 -g 1000 .data/storage   # Dateien der Anwendung (Benutzer node im Container)
docker compose up -d --build              # COMPOSE_FILE in .env wählt die Produktionsdatei
docker compose logs -f app                # Migrationen laufen beim Start
```

Voraussetzungen: Der DNS-Eintrag von `APP_DOMAIN` zeigt auf den Server, Ports 80/443 sind offen.
`APP_URL` ist `https://<APP_DOMAIN>`. **Nie `db:seed` ausführen** – das lädt Demo-Daten.

- **Client-Adressen:** Caddy ersetzt `X-Forwarded-For` durch die echte Adresse; nur deshalb setzt
  die Produktionsdatei `TRUST_PROXY=true`. Die Anwendung darf keinen eigenen Port nach außen
  bekommen – sonst ließen sich Rate-Limits mit gefälschten Kopfzeilen umgehen.
- **Update:** `git pull && docker compose up -d --build` (Migrationen laufen beim Start).
- **Befehle im Container** (dort gibt es kein pnpm):
  `docker compose exec app node_modules/.bin/tsx --tsconfig tsconfig.tools.json scripts/<skript>.ts …`

## Installation mit Dokploy

Für Server mit [Dokploy](https://dokploy.com) gibt es `docker-compose.dokploy.yml`. Domain und HTTPS
übernimmt Dokploys Traefik, Caddy entfällt.

1. **Projekt → Create Service → Compose**, Quelle: dieses Git-Repository, Branch `main`,
   **Compose Path** `./docker-compose.dokploy.yml`.
2. **Environment:** Inhalt von `.env.production.example` einfügen und ausfüllen – **ohne**
   `COMPOSE_FILE`, `APP_DOMAIN`, `HTTP_PORT`, `HTTPS_PORT` (die braucht nur die Caddy-Variante).
   `APP_URL` ist `https://<domain>` – genau die Adresse aus der Adresszeile des Browsers (ohne
   Schrägstrich am Ende). Weicht sie ab, lehnt Better Auth jede Anmeldung ab („Anmeldung nicht
   möglich“). Secrets mit `openssl rand -hex 32` erzeugen – **nicht** `-base64`: Die
   Datenbank-Passwörter stehen in Verbindungs-URLs, in denen `/`, `+` und `=` nicht funktionieren.
3. **Domains:** Domain für den Service `app`, Container-Port **3000**, HTTPS an (Let's Encrypt).
   Der DNS-Eintrag der Domain zeigt auf den Server.
4. **Deploy.** Beim Start laufen die Migrationen (Logs des Service `app`).
5. **Erste Betreiber:in:** im Dokploy-Terminal des Containers `app` (öffnet in `/`, daher zuerst
   `cd /app`):
   `node_modules/.bin/tsx --tsconfig tsconfig.tools.json scripts/platform-operator.ts add <email> --create "<Name>"`
   Das Skript zeigt einmalig ein Startpasswort – damit anmelden und es unter `/plattform` (Abschnitt „Passwort“) sofort
   ändern (funktioniert auch ohne SMTP).
   – danach wie unten unter „Plattformbetrieb und erste Organisation“.

Die Anwendung veröffentlicht keinen Port und ist nur über Traefik erreichbar; deshalb vertraut sie
`X-Forwarded-For` (`TRUST_PROXY=true`). **Keinen Port für `app` freigeben.**

**Daten** liegen nur in benannten Volumes (`postgres-data`, `app-files`, `db-dumps`) – Dokploy
klont das Repository bei jedem Deploy neu. Achtung: Beim Löschen des Service mit „Volumes löschen“
sind alle Daten weg.

**Sicherung mit Dokploy** (statt `scripts/backup.sh`; die Übersicht `/admin/backup` bleibt dann
leer):

- **Schedules → Compose Job** im Service `postgres`, täglich z. B. `0 3 * * *`:
  `sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > /dumps/db-$(date +%u).sql.gz'`
  (sieben rotierende Tages-Dumps).
- **Volume Backups** der Volumes `db-dumps` und `app-files` auf ein S3-Ziel eines deutschen
  Anbieters, täglich nach dem Dump. Das Volume `postgres-data` nicht direkt sichern – eine Kopie der
  laufenden Datenbank ist nicht konsistent; dafür gibt es die Dumps.
- **Wiederherstellung einmal üben:** Dump in eine leere Datenbank einspielen
  (`gunzip -c db-N.sql.gz | psql -U gp_owner gruendungsplattform`).

### Umzug auf einen anderen Server (Dokploy → Dokploy)

Zieht die ganze Plattform mit allen Organisationen, Konten, Passwörtern, Einstellungen und Dateien
um. Nutzer:innen melden sich danach einmal neu an (neue Domain = neue Sitzung), registrieren sich aber
nicht neu. Ausfallzeit: etwa 15–30 Minuten.

**Wichtig:** `BETTER_AUTH_SECRET` muss auf dem neuen Server **genau gleich** sein – damit sind die
Schlüssel der Zwei-Faktor-Anmeldung verschlüsselt. Mit einem neuen Secret kommt niemand mit 2FA mehr
hinein. Alle anderen Secrets (Datenbank-Passwörter) dürfen neu sein.

Was sich mit der Domain ändert: alte Kalender-Abo-Adressen, Einladungs- und Reset-Links zeigen auf die
alte Domain (vorher prüfen, ob es offene Einladungen gibt). E-Mails von einer neuen Absenderdomain
brauchen SPF und DKIM für diese Domain.

**1. Alter Server: Stand einfrieren und sichern** (per SSH; Namen mit `docker ps` bzw.
`docker volume ls` nachsehen – Dokploy stellt jedem Namen das Projekt voran):

```bash
docker ps --format '{{.Names}}' | grep -E 'app|postgres'      # Container finden
OLD_APP=<name-des-app-containers>; OLD_PG=<name-des-postgres-containers>
FILES_VOL=$(docker volume ls -q | grep app-files)

docker stop "$OLD_APP"                                         # ab hier keine Änderungen mehr
docker exec "$OLD_PG" sh -c 'pg_dump --no-owner -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > gp-db.sql.gz
docker run --rm -v "$FILES_VOL":/data:ro -v "$PWD":/out alpine tar czf /out/gp-files.tar.gz -C /data .
gunzip -c gp-db.sql.gz | grep -c 'CREATE TABLE'                # Plausibilität: gut 70 Tabellen
```

Aus der Dokploy-Environment des alten Service notieren: `BETTER_AUTH_SECRET`, SMTP-Zugang,
KI-Schlüssel (`MISTRAL_API_KEY` usw.). Beide Archive auf den neuen Server kopieren
(`scp gp-db.sql.gz gp-files.tar.gz <neuer-server>:`). Sie enthalten alle Personendaten – nach dem
Umzug auf beiden Servern löschen.

**2. Neuer Server: Service anlegen** wie unter „Installation mit Dokploy“ (Schritte 1–4), mit dem
alten `BETTER_AUTH_SECRET`, neuer `APP_URL` und neuer Domain. Der erste Deploy legt eine leere,
migrierte Datenbank und die Rolle der Anwendung an. **Keine** Betreiber:in anlegen – die kommt mit den
Daten.

**3. Neuer Server: Daten einspielen**

```bash
NEW_APP=<name-des-app-containers>; NEW_PG=<name-des-postgres-containers>
FILES_VOL=$(docker volume ls -q | grep app-files)               # das Volume des neuen Projekts

docker stop "$NEW_APP"
# Leere Datenbank ersetzen (Name und Benutzer aus der Environment, Standard gp_owner/gruendungsplattform)
docker exec "$NEW_PG" sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
gunzip -c gp-db.sql.gz | docker exec -i "$NEW_PG" sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" "$POSTGRES_DB"' > /dev/null
docker run --rm -v "$FILES_VOL":/data -v "$PWD":/in alpine sh -c 'tar xzf /in/gp-files.tar.gz -C /data && chown -R 1000:1000 /data'
docker start "$NEW_APP"
```

Beim Start laufen die Migrationen erneut: Sie bringen einen älteren Stand auf den aktuellen und
setzen Passwort und Rechte der Rolle `gp_app` für die neue Umgebung (Logs des Service `app` prüfen).

**4. Prüfen:** mit einem bestehenden Konto anmelden (auch eines mit 2FA), eine Datei herunterladen
(Dateiablage), unter `/admin/ki` das Modell prüfen, eine Test-E-Mail auslösen (z. B. „Passwort
vergessen“). Danach in Dokploy die Sicherung neu einrichten (siehe „Sicherung mit Dokploy“), den alten
Service stoppen und die Archive löschen.

## Plattformbetrieb und erste Organisation

Organisationen legen Betreiber:innen der Plattform unter `/plattform` an (ADR 0024). Wer die
Plattform betreibt, entscheidet nur der Server. Lokal mit `pnpm`, auf dem Server im Container
(`docker compose exec app node_modules/.bin/tsx --tsconfig tsconfig.tools.json
scripts/platform-operator.ts add …`):

```bash
pnpm platform:operator add betrieb@hochschule.de --create "Vorname Nachname"   # neues Konto
pnpm platform:operator add person@hochschule.de                               # vorhandenes Konto
pnpm platform:operator list
pnpm platform:operator remove person@hochschule.de
```

Mit `--create` entsteht ein Konto mit zufälligem Startpasswort, das das Skript einmalig im Terminal
zeigt (nicht in den Logs): Die Person meldet sich damit an, ändert es unter `/plattform` (Abschnitt „Passwort“), richtet die Zwei-Faktor-Anmeldung ein (Pflicht) und legt unter
`/plattform` die erste Organisation an. Deren erste Administrator:in erhält eine Einladung per E-Mail.
Jede Aktion steht im Plattformprotokoll und im Protokoll der Organisation.

## Sicherung

Sicherungen sind Aufgabe des Betriebs, nicht der Anwendung (ADR 0022): `pg_dump` braucht eine
Datenbankrolle, die die Mandantentrennung umgeht – die Anwendung bekommt eine solche Rolle nie.
Die Anwendung zeigt Admins nur den Stand (`/admin/backup`), den das Skript in die Tabelle
`backup_run` schreibt.

## Sicherung einrichten

`pnpm backup` (`scripts/backup.sh`) sichert die Datenbank und – beim Dateispeicher `fs` – die Dateien
nach `backups/<zeitstempel>/`. Einstellungen in `.env` (Vorlage `.env.example`):

| Variable                    | Bedeutung                                                      | Standard  |
| --------------------------- | -------------------------------------------------------------- | --------- |
| `BACKUP_DIR`                | Zielverzeichnis                                                | `backups` |
| `BACKUP_KEEP_DAYS`          | Sicherungen, die älter sind, löscht das Skript nach jedem Lauf | `30`      |
| `BACKUP_PASSPHRASE_FILE`    | Datei mit der Passphrase; verschlüsselt mit gpg (AES-256)      | leer      |
| `BACKUP_REQUIRE_ENCRYPTION` | `true`: ohne Passphrase bricht das Skript ab                   | `false`   |

In Produktion immer verschlüsseln (`BACKUP_REQUIRE_ENCRYPTION=true`) und die Passphrase getrennt von
den Sicherungen aufbewahren (Passwortmanager, Ausdruck im Tresor). Ohne sie lässt sich keine Sicherung
wiederherstellen. Das Sicherungsverzeichnis gehört auf ein anderes Laufwerk oder per `rsync`/`rclone`
zusätzlich an einen zweiten Ort (deutscher Hoster).

Bei S3 als Dateispeicher sichert das Skript nur die Datenbank; den Bucket sichern Sie mit den
Werkzeugen des Speicheranbieters (Versionierung, Replikation).

### Zeitplan mit systemd

```ini
# /etc/systemd/system/gp-backup.service
[Unit]
Description=Gründungsplattform: Sicherung

[Service]
Type=oneshot
User=gp
WorkingDirectory=/srv/gruendungsplattform
ExecStart=/usr/bin/bash scripts/backup.sh
```

```ini
# /etc/systemd/system/gp-backup.timer
[Unit]
Description=Gründungsplattform: tägliche Sicherung

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
```

Aktivieren mit `systemctl enable --now gp-backup.timer`. Alternativ per cron:
`30 2 * * * cd /srv/gruendungsplattform && bash scripts/backup.sh >> /var/log/gp-backup.log 2>&1`.

Die Sicherung läuft vor dem Löschjob der Anwendung (3:30 Uhr, `docs/retention.md`). Admins sehen unter
„Sicherungen“ eine Warnung, wenn die letzte erfolgreiche Sicherung älter als 26 Stunden ist oder der
letzte Lauf fehlgeschlagen ist.

## Wiederherstellen

```bash
# Probe in eine eigene Datenbank – regelmäßig, z. B. monatlich
BACKUP_PASSPHRASE_FILE=/pfad/zur/passphrase RESTORE_DB=gp_restore_test pnpm restore backups/<zeitstempel>

# Ernstfall: überschreibt die Datenbank (fragt nach) und die Dateien, setzt die Rechte neu
BACKUP_PASSPHRASE_FILE=/pfad/zur/passphrase pnpm restore backups/<zeitstempel>
```

Vor dem Ernstfall die Anwendung stoppen. Eine Wiederherstellung betrifft immer die ganze Plattform mit
allen Organisationen; einzelne Daten einer Organisation stellen Admins über „Datenexport“ und
„Datenauskunft“ bereit.

Nach einer Wiederherstellung gilt das Löschkonzept weiter: Daten, die seit der Sicherung gelöscht
wurden, kommen zurück. Löscht der tägliche Job sie nicht wieder (Fristen), müssen sie erneut gelöscht
werden – Löschungen von Teams stehen im Protokoll der Organisation.
