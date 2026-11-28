# ADR 0005: Eine deklarative Policy-Schicht für UI, API und KI

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Rechte müssen an genau einer Stelle entschieden werden – und für Oberfläche, API und KI-Assistent
identisch sein. Die Grundregel ist einfach: Beratungsteam sieht alles in der eigenen Organisation,
Gründungsteams nur ihr Team.

## Entscheidung

- Eigene, kleine Policy-Schicht in `layers/core/shared/policy.ts` (reine Funktionen): Jede Aktion
  (`<modul>.<entität>.<verb>`) hat je Rolle eine **Reichweite**: `org`, `team`, `self` oder keine.
- Module deklarieren ihre Aktionen in `module.ts`; daraus entsteht eine Policy für Client und Server.
- **Fail closed:** unbekannte Aktionen und Team-/Self-Rechte ohne Angabe der Ressource werden abgelehnt.
- Der Request-Kontext bündelt Person, Organisation, Rolle, Teams und die an sie gebundene Policy
  (`ctx.authorize`, `ctx.can`, `ctx.teamScope`). Derselbe Kontext wird für KI-Aufrufe verwendet.
- `docs/permissions.md` wird aus den Deklarationen **generiert**.
- Feinere Sichtbarkeitsregeln (Entwürfe, interne Aufgaben) stehen in den Services und sind getestet.

## Alternativen

- CASL: mächtig, aber die Regeln wären weniger gut als Matrix darstellbar und die Bibliothek für das
  einfache Rollenmodell überdimensioniert.
- Rechteprüfung nur in den Handlern: verstreut und schwer zu prüfen.

## Konsequenzen

- Ein Test stellt sicher, dass Gründer:innen organisationsweite Rechte nur für ausdrücklich geteilte
  Inhalte erhalten und Admins mindestens die Reichweite der Berater:innen haben.
- Der Admin gehört damit zum Beratungsteam (offene Frage O2).
- Ein Super-Admin über alle Organisationen braucht eine Erweiterung (I8).
