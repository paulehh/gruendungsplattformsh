# ADR 0023: Personen entfernen über die Regeln der Fremdschlüssel

- **Status:** angenommen
- **Datum:** 2026-11-29 (Session 8)
- **Ergänzt:** ADR 0003 (Row-Level-Security), ADR 0021 (Datenauskunft), ADR 0022 (Löschkonzept)

## Kontext

I9 verlangt, dass Admins eine Person vollständig entfernen und ihre Historie anonymisieren können –
der Löschweg „Konto“ des Löschkonzepts. Eine Person kann mehreren Organisationen angehören (I7); die
Admins einer Organisation dürfen nur über deren Daten entscheiden. Auf `user` zeigen 39 Spalten aus
13 Modulen, und jedes neue Modul bringt weitere mit.

## Entscheidung

- **Die Fremdschlüssel auf `user` sind die Regel.** Beim Anlegen einer Spalte entscheidet das Modul
  ohnehin, was beim Löschen eines Kontos passiert: `on delete cascade` heißt „gehört der Person“
  (Mitgliedschaft, Teamzuordnung, Kalender-Abo, Abmeldung vom Wochenüberblick, KI-Gespräche),
  `on delete set null` heißt „hat die Person geschrieben, bleibt ohne Namen“ (Notizen, Bewertungen,
  Aufgaben, Kommentare, Protokoll). Andere Regeln (`restrict`, `no action`) sind nicht erlaubt.
- **Entfernen aus einer Organisation wendet diese Regeln an – nur in dieser Organisation.**
  `removePersonFromOrganization` (Kern) liest die Fremdschlüssel aus dem Katalog der Datenbank und
  löscht bzw. leert die Spalten mit `organization_id = <Organisation>`, in einer Transaktion mit
  Mandantenkontext; RLS begrenzt jede Anweisung zusätzlich. Neue Module sind damit ohne
  Registrierung abgedeckt. Eine Tabelle mit Personenbezug ohne `organization_id` (außer den
  globalen Identitätstabellen) bricht das Entfernen ab, ein Integrationstest prüft das.
- **Das Konto wird gelöscht, sobald keine Mitgliedschaft mehr besteht** – auch keine deaktivierte.
  Dafür handelt die Transaktion kurz als die entfernte Person (`app.user_id`), damit RLS deren
  Mitgliedschaften in allen Organisationen zeigt, und sperrt die Zeile in `user`; eine gleichzeitig
  angenommene Einladung wartet und scheitert dann, statt ihre Mitgliedschaft zu verlieren. Mit dem
  Konto gehen Name, E-Mail-Adresse, Passwort und Sitzungen.
- **Offene Einladungen an die Adresse werden widerrufen**, damit ein alter Link die Person nicht
  zurückbringt. Das Protokoll vermerkt `admin.member.removed` nur mit IDs und Anzahlen.
- **Die Datenauskunft kommt vorher.** Nach dem Entfernen gibt es nichts mehr auszukünften; der
  Dialog weist darauf hin und verlinkt die Datenauskunft.
- **Deaktivieren beendet die Sitzungen**, wenn die Person keine aktive Mitgliedschaft mehr hat; wer
  noch in einer anderen Organisation arbeitet, bleibt angemeldet.
- Better Auth darf Konten nicht selbst löschen (`/delete-user` ist abgeschaltet): Sonst blieben die
  Regeln für die Historie und die Prüfung der übrigen Mitgliedschaften außen vor.

## Alternativen

- **Registry je Modul** (`registerPersonRemovalSource`) wie beim Datenexport: mehr Code in jedem
  Modul, und eine vergessene Quelle bliebe unbemerkt. Beim Export braucht es die Registry, weil
  Spalten erst übersetzt und formatiert werden müssen; beim Entfernen reicht die Regel des
  Fremdschlüssels.
- **Nur deaktivieren, nie löschen:** erfüllt das Recht auf Löschung (Art. 17 DSGVO) nicht.
- **Konto sofort löschen, auch bei weiteren Mitgliedschaften:** Die Admins einer Organisation würden
  über Daten einer anderen entscheiden.
- **Namen in Texten ersetzen:** Freitexte (Notizen, Kommentare) können die Person weiterhin nennen.
  Das lässt sich nicht verlässlich automatisch finden; die Organisation prüft solche Inhalte bei
  Bedarf selbst (siehe `layers/admin/README.md`).

## Folgen

- Neue Spalten mit Personenbezug brauchen `organization_id` in ihrer Tabelle und eine bewusste
  Regel `cascade` oder `set null`. Oberflächen zeigen fehlende Namen neutral an
  („Unbekannte Person“ o. ä.).
- Das Protokoll verliert bei entfernten Personen die handelnde Person (`actor_id` wird leer); der
  Eintrag selbst bleibt für die Frist des Löschkonzepts.
- Hängende Tokens (Passwort-Rücksetzung, vertrauenswürdige Geräte) verfallen mit ihrer Frist.
