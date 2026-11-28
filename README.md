# Gründungsplattform

Webplattform für die **Gründungsberatung an Hochschulen**: Beratungsteams betreuen Gründungsteams,
Gründungsteams arbeiten an ihrem Vorhaben. Kern ist die **Reifegrad-Bewertung** (Innovation Readiness
Level: 6 Dimensionen × 9 Stufen) mit Selbst- und Fremdbewertung, Vergleich und Vorschlägen fürs nächste
Level. Mandantenfähig, DSGVO-orientiert, ohne CDNs und Drittanbieter-Requests im Browser.

> Stand: Prototyp nach Session 1. Was fertig ist und was nicht, steht in
> [`docs/sessions/0001-fundament-und-prototyp.md`](docs/sessions/0001-fundament-und-prototyp.md) und
> [`BACKLOG.md`](BACKLOG.md).

## Schnellstart

Voraussetzungen: **Node 24 LTS** (`nvm use`), **pnpm ≥ 10**, **Docker** mit Compose.

```bash
cp .env.example .env     # lokale Konfiguration, Ports bei Bedarf anpassen
pnpm install
pnpm demo:setup          # startet Postgres, S3-Speicher und Mailpit, migriert, lädt Demo-Daten
pnpm dev                 # http://localhost:3400
```

Alternativ als Container (Produktions-Build, wendet Migrationen beim Start an):

```bash
docker compose --profile app up -d --build
pnpm db:seed             # Demo-Daten einmalig laden
```

| Dienst                                               | Adresse               |
| ---------------------------------------------------- | --------------------- |
| Anwendung                                            | http://localhost:3400 |
| Mailpit (E-Mails der Einladungen)                    | http://localhost:8125 |
| PostgreSQL                                           | localhost:54329       |
| S3-Speicher (SeaweedFS, nur bei `STORAGE_DRIVER=s3`) | http://localhost:9100 |

Die Ports sind bewusst ungewöhnlich gewählt und in `.env` änderbar.

## Demo-Zugänge

Passwort für alle: `gruenden-2026`. Die Zugänge erscheinen auch auf der Login-Seite, solange
`DEMO_MODE=true` gesetzt ist (niemals in Produktion).

| Organisation               | Rolle                       | E-Mail                       |
| -------------------------- | --------------------------- | ---------------------------- |
| Gründungszentrum Nordstadt | Admin                       | `admin@nordstadt.example`    |
| Gründungszentrum Nordstadt | Gründungsberater:in         | `beratung@nordstadt.example` |
| Gründungszentrum Nordstadt | Gründer:in, Team SolarSense | `team@nordstadt.example`     |
| Gründungszentrum Nordstadt | Gründer:in, Team MediTrack  | `team2@nordstadt.example`    |
| Startup Service Südhafen   | Admin                       | `admin@suedhafen.example`    |
| Startup Service Südhafen   | Gründungsberater:in         | `beratung@suedhafen.example` |
| Startup Service Südhafen   | Gründer:in, Team HafenLogik | `team@suedhafen.example`     |

### Der Ablauf zum Durchklicken

1. **Als `team2@nordstadt.example`:** Start → „Reifegrad ansehen“ → Selbstbewertung starten, sechs
   Dimensionen bewerten und abgeben.
2. **Als `beratung@nordstadt.example`:** Reifegrad → MediTrack („Fremdbewertung ausstehend“) →
   Fremdbewertung starten (die Selbstbewertung steht daneben) und abgeben → Vergleich mit Radar-Chart
   und hervorgehobenen Abweichungen → Reiter „Vorschläge“: erzeugen, freigeben, als Aufgabe zuweisen.
   SolarSense zeigt den Verlauf über drei Runden.
3. **Als Gründer:in:** Vergleich, freigegebene Vorschläge und die neue Aufgabe sehen; im KI-Assistenten
   fragen. Eine Steuerfrage erzeugt eine Gesprächsanfrage beim Beratungsteam.
4. **Als Berater:in:** Gründungsteams als Tabelle und Kanban, Teamseite, Kalender, Gesprächsanfragen,
   Wissensdatenbank mit Suche und Import.
5. **Als `admin@nordstadt.example`:** Nutzer:innen einladen, Primärfarbe und Logo setzen (wirkt sofort),
   Reifegrad-Modell bearbeiten, KI-Einstellungen und Audit-Log.
6. **Als Südhafen-Zugang:** eigene Farbe, eigenes Modell, eigene Teams – nichts von Nordstadt.

## Befehle

| Zweck                                                       | Befehl                                               |
| ----------------------------------------------------------- | ---------------------------------------------------- |
| Entwicklung                                                 | `pnpm dev`                                           |
| Typen, Lint, Format, Unit-Tests                             | `pnpm check`                                         |
| Integrationstests gegen echtes PostgreSQL                   | `pnpm test:integration`                              |
| End-to-End-Tests (Produktions-Build, eigene Datenbank, axe) | `pnpm test:e2e`                                      |
| Migration erzeugen / anwenden                               | `pnpm db:generate` / `pnpm db:migrate`               |
| Demo-Daten laden / alles zurücksetzen                       | `pnpm db:seed` / `pnpm db:reset`                     |
| Backup / Wiederherstellung                                  | `pnpm backup` / `pnpm restore backups/<zeitstempel>` |
| Rechte-Matrix neu erzeugen                                  | `pnpm docs:permissions`                              |

Für die End-to-End-Tests einmalig den Browser installieren: `pnpm --filter @gp/e2e install:browsers`.

## Aufbau

```
app/            App-Shell
layers/         ein Nuxt-Layer je Modul (core, ui, readiness, crm, knowledge, assistant, admin, …)
drizzle/        Datenbank-Migrationen
scripts/        Migration, Seed, Backup, Doku-Generator
e2e/            Playwright-Tests
docs/           ADRs, Domänenmodell, Rechte-Matrix, Session-Protokolle
```

Technik: Nuxt 4 / Vue 3 / TypeScript, PostgreSQL mit Row Level Security und pgvector, Drizzle ORM,
Better Auth, Zod, KERN UX. Details und Begründungen in [`docs/adr/`](docs/adr/).

## Dokumentation

- [`AGENTS.md`](AGENTS.md) – Arbeitsanweisung für Coding Agents (Architektur, Konventionen, Definition of Done)
- [`BACKLOG.md`](BACKLOG.md) – Epics, Stories, technische Schulden, offene Fragen, Session-Plan
- [`docs/domain.md`](docs/domain.md) – Glossar und Datenmodell
- [`docs/permissions.md`](docs/permissions.md) – Rollen- und Rechte-Matrix, KI-Datenklassen (generiert)
- [`docs/adr/`](docs/adr/) – Architekturentscheidungen
- [`CHANGELOG.md`](CHANGELOG.md), [`docs/sessions/`](docs/sessions/) – Verlauf

## Lizenzhinweise

KERN UX (`@kern-ux/native`) steht unter EUPL-1.2, die Icons (Material Symbols) unter Apache-2.0. Das
mitgelieferte Reifegrad-Modell ist eigenständig formuliert; zur Abgrenzung von bestehenden Modellen
siehe die offenen Fragen in `BACKLOG.md`.
