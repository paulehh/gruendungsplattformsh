# ADR 0002: Modularisierung über Nuxt Layers und Modul-Registry

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Es werden viele Fachmodule folgen. Ein neues Modul soll ohne Eingriff in den Kern entstehen, pro
Organisation abschaltbar sein und Navigation, Rechte sowie Erweiterungen anderer Seiten mitbringen.

## Entscheidung

- Jedes Modul ist ein **Nuxt Layer** unter `layers/<id>` (Seiten, Komponenten, Server-Routen, Schema,
  Tests, Texte, README). Nuxt registriert das Verzeichnis `layers/` automatisch.
- Jeder Layer exportiert in `module.ts` eine **Moduldefinition** (`defineModule`): Rechte, Navigation,
  Reiter für die Teamseite, Widgets für die Startseite, Status (`active`/`planned`), Abschaltbarkeit.
- Ein kleines Nuxt-Modul im Kern (`layers/core/modules/registry.ts`) sammelt alle `module.ts` ein und
  stellt sie als `#gp/modules` für Client und Server bereit – inklusive des Typs `AppAction` (Vereinigung
  aller Rechte-Namen), sodass Tippfehler bei Rechten zur Übersetzungszeit auffallen.
- Erlaubte Abhängigkeiten: `core` ← `ui` ← Fachmodule; `knowledge` ← `assistant` ← `readiness`;
  `crm` ← `assistant`. Zugriff auf andere Module nur über deren Services oder `shared/`.
- Wo die Richtung umgekehrt wäre, gibt es **Registries**: Module melden KI-Kontextquellen beim
  Assistenten an und Reiter bei der Teamseite, statt dass diese die Module kennen.
- Tabellen, die mehrere Module brauchen (Organisation, Team, Aufgabe), liegen im Kern.

## Alternativen

- Eine Registrierungsdatei von Hand pflegen: einfacher, aber jede Erweiterung fasst eine zentrale Datei an.
- Eigenständige npm-Pakete je Modul: mehr Isolation, deutlich mehr Aufwand für Build und Typen.
- Rechte zur Laufzeit registrieren (Plugins): verliert die Typprüfung.

## Konsequenzen

- „Neues Modul“ ist ein dokumentierter Ablauf in `AGENTS.md`.
- `module.ts` muss isomorph sein (keine Server-Importe).
- Die Abhängigkeitsrichtung ist bislang Konvention, nicht technisch erzwungen (Schuld T13).
- Nitro lädt die erzeugte Registry nur dann über den Bundler, wenn sie eine `.ts`-Datei ist – als
  `.mjs` würde sie im Dev-Modus direkt von Node geladen und an den Layer-Importen scheitern.
