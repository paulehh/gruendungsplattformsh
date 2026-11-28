# ADR 0001: Tech-Stack und Versionen

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Die Plattform soll über viele Sessions wachsen, DSGVO-konform on-premise oder bei deutschen Hostern
laufen und ohne externe Laufzeitabhängigkeiten im Browser auskommen. Der Stack war im Auftrag
weitgehend vorgegeben; festzulegen waren die konkreten Versionen.

## Entscheidung

- **Nuxt 4.7 / Vue 3.5 / TypeScript (strict)**, Server-API über Nitro; pnpm-Workspace.
- **PostgreSQL 17 mit pgvector**, **Drizzle ORM 0.45** und drizzle-kit, Treiber `pg`.
- **Better Auth 1.7**, **Zod 4**, **Vitest 5**, **Playwright 1.65** mit axe-core.
- **Node 24 LTS** als Laufzeit (`.nvmrc`, `engines`): Nuxt 4.7 unterstützt Node 22/24/26, nicht die
  ungerade Version 25.
- **TypeScript 6.0.x** statt 7: `typescript-eslint` unterstützt TypeScript 7 noch nicht
  (Peer-Abhängigkeit `<6.1.0`).
- Drittanbieter-Pakete werden **zentral im Root-`package.json`** deklariert; die Layer sind
  Workspace-Pakete ohne eigene Abhängigkeiten. So gibt es von jeder Bibliothek genau eine Instanz.

## Alternativen

- TypeScript 7 sofort: scheitert an der Lint-Toolchain.
- Abhängigkeiten je Layer deklarieren: sauberer, aber Risiko doppelter Instanzen (z. B. Drizzle mit
  unterschiedlichen Peer-Auflösungen). Wird sinnvoll, sobald ein Modul wirklich eigene Pakete braucht.
- SPA statt SSR: einfacher, aber Erscheinungsbild und erste Ansicht kämen erst nach dem Laden.

## Konsequenzen

- TypeScript und Node werden angehoben, sobald die Werkzeuge nachziehen (Schuld T12).
- `pnpm check` (Typen, Lint, Format, Unit-Tests) ist das gemeinsame Qualitätstor.
- pg-boss und Yjs sind Teil des Zielbilds, aber in Session 1 noch nicht im Einsatz (ADR 0007, 0012).
