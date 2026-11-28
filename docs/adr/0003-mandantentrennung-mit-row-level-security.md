# ADR 0003: Mandantentrennung mit organization_id und Row Level Security

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Organisationen müssen strikt getrennt sein. Ein vergessener Filter in einer Abfrage darf nicht
zu einem Datenleck zwischen Mandanten führen.

## Entscheidung

- Jede fachliche Tabelle trägt `organization_id` **und** eine RLS-Policy
  (`tenantIsolation(...)`): Zeilen sind nur sichtbar und schreibbar, wenn `organization_id` dem
  Wert der Sitzungsvariable `app.org_id` entspricht.
- Die Anwendung verbindet sich als **eigene Rolle ohne Superuser- und BYPASSRLS-Recht** (`gp_app`).
  Migrationen und Seeds laufen als Eigentümer-Rolle. `pnpm db:migrate` legt die Laufzeit-Rolle an,
  vergibt Rechte und **bricht ab, wenn eine Tabelle mit `organization_id` kein RLS hat**.
- Der Kontext wird **pro Transaktion** gesetzt (`set_config(..., true)` in `withTenant`), damit er in
  gepoolten Verbindungen nicht in die nächste Anfrage durchsickert. Ohne Kontext sieht die Anwendung
  keine Mandantendaten.
- Der Request-Kontext wird in zwei Schritten aufgelöst: erst nur die Person (sie darf ihre eigenen
  Mitgliedschaften lesen), dann die Organisation.
- Einladungen werden vor der Anmeldung über eine zweite Policy gefunden, die genau die Einladung zum
  vorgelegten Token-Hash freigibt.

## Alternativen

- Nur Filter in der Anwendung: eine einzige vergessene Bedingung genügt für ein Leck.
- Schema oder Datenbank je Mandant: stärkste Trennung, aber aufwendig bei Migrationen und vielen Mandanten.
- RLS über eine SQL-Funktion statt Inline-Ausdruck: lesbarer, braucht aber eine eigene Migration vor
  den Policies; der Inline-Ausdruck kommt ohne aus.

## Konsequenzen

- Integrationstests prüfen die Trennung mit der echten Laufzeit-Rolle.
- Fremdschlüsselprüfungen umgehen RLS: IDs aus Nutzereingaben müssen erst unter RLS geladen werden
  (Regel in `AGENTS.md`, Schuld T6).
- `membership` ist für die eigene Person organisationsübergreifend lesbar; Abfragen darauf brauchen
  einen expliziten Organisationsfilter (T7).
- Die Identitätstabellen von Better Auth sind global und ohne RLS (T4).
- Die Trennung zwischen Teams einer Organisation leistet die Policy-Schicht, nicht RLS (M6).
