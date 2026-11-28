# Layer `admin` – Administration der Organisation

Module I (Userverwaltung) und L (Custom Design / Branding) der Gesamtvision, dazu Modul-Flags und das
Protokoll sicherheitsrelevanter Aktionen. Alles hier ist **Administrator:innen der eigenen
Organisation** vorbehalten (`rules.adminOnly`).

Der Layer bringt **keine eigenen Tabellen** mit. Er arbeitet auf den Kern-Tabellen `membership`,
`invitation`, `organization_branding`, `organization_module` und `audit_log` (alle mit RLS).

## Seiten

| Pfad                      | Zweck                                                                      |
| ------------------------- | -------------------------------------------------------------------------- |
| `/admin/nutzer`           | Mitglieder mit Rolle/Status, Einladen, offene und frühere Einladungen      |
| `/admin/erscheinungsbild` | Logo, Primärfarbe mit Live-Kontrastprüfung, Impressum und Datenschutz      |
| `/admin/betreuungsphasen` | Betreuungsphasen anlegen, umbenennen, sortieren, leere entfernen (B8)      |
| `/admin/module`           | Fachmodule pro Organisation ein-/ausschalten                               |
| `/admin/protokoll`        | Audit-Log, paginiert, neueste zuerst                                       |
| `/einladung/<token>`      | Öffentlich: Einladung annehmen (Konto anlegen oder bestehendes verknüpfen) |

## API

| Methode und Pfad                       | Recht                     |
| -------------------------------------- | ------------------------- |
| `GET /api/admin/members`               | `admin.member.read`       |
| `PATCH /api/admin/members/:id`         | `admin.member.manage`     |
| `GET/POST /api/admin/invitations`      | `admin.invitation.manage` |
| `DELETE /api/admin/invitations/:id`    | `admin.invitation.manage` |
| `GET/PUT /api/admin/branding`          | `admin.branding.manage`   |
| `POST/DELETE /api/admin/branding/logo` | `admin.branding.manage`   |
| `GET/PUT /api/admin/phases`            | `admin.phase.manage`      |
| `GET /api/admin/modules`, `PUT …/:id`  | `admin.module.manage`     |
| `GET /api/admin/audit?page=`           | `admin.audit.read`        |
| `GET /api/invitations/:token`          | öffentlich, Rate-Limit    |
| `POST /api/invitations/:token/accept`  | öffentlich, Rate-Limit    |

## Abläufe und Regeln

**Mitglieder.** `:id` ist die ID der Mitgliedschaft, nicht der Person. Niemand ändert die eigene
Rolle oder deaktiviert sich selbst (`self_change`). Die letzte aktive Administrator:in kann weder
herabgestuft noch deaktiviert werden (`last_admin`); die Admin-Zeilen werden dafür gesperrt, damit sich
zwei Admins nicht gleichzeitig gegenseitig herabstufen können. Die Mitgliederliste filtert explizit
nach Organisation, weil RLS einer Person auch ihre eigenen Mitgliedschaften in anderen Organisationen
zeigt.

**Einladungen.** Gültig 7 Tage, einmal verwendbar. Gespeichert wird nur der SHA-256-Hash des Tokens;
der Link steht in der E-Mail und genau einmal in der API-Antwort (zum Kopieren, falls kein Mailversand
eingerichtet ist). Erneutes Einladen derselben Adresse widerruft die vorherige offene Einladung. Der
Mailversand passiert nach dem Commit und lässt die Einladung bei Fehlern bestehen.

**Annehmen ohne Anmeldung.** `withInvitationToken` (Kern) erlaubt unter RLS genau die eine Einladung
zum Token zu lesen. Alles Weitere läuft in `withTenant` der einladenden Organisation: Konto anlegen
(falls nötig), Mitgliedschaft anlegen oder reaktivieren, bei Gründer:innen Teamzuordnung, Einladung als
angenommen markieren, Audit-Eintrag mit der neuen Person als Akteur:in. Unbekannte, abgelaufene,
widerrufene und verbrauchte Tokens sind nach außen nicht unterscheidbar (`invitation_invalid`, 404).
Existiert das Konto bereits, werden Name und Passwort ignoriert – die Person meldet sich mit ihrem
bestehenden Passwort an.

**Erscheinungsbild.** Die Primärfarbe muss `#rrggbb` sein und auf Weiß mindestens 4,5 : 1 Kontrast
haben (`checkPrimaryColor`), sonst `invalid_color` bzw. `low_contrast`. `null` = Plattform-Standard.
Logos: PNG, JPEG oder WebP bis 512 KB, erkannt an den Magic Bytes – Dateiname und Content-Type des
Browsers zählen nicht, SVG wird bewusst abgelehnt. Jede Änderung setzt `updated_at`; das ist der
Cache-Buster für `/api/branding/theme.css` und das Logo. Die Seiten rufen danach
`useSession().refresh()` auf, dadurch wirkt die Änderung ohne Neuladen.

**Betreuungsphasen.** Gespeichert wird die ganze Liste auf einmal (`PUT`, Reihenfolge = Liste,
`planColumns` aus `ui/shared/kanban.ts`). Umbenennen und Umsortieren lassen die Zuordnung der Teams
unberührt. Eine Phase, in der noch Teams sind, lässt sich nicht entfernen (`team_phase_in_use`, 409);
die Seite sperrt dann „Entfernen“ und nennt den Grund. Mindestens eine, höchstens zwölf Phasen.
Jede Änderung schreibt `admin.phase.updated` ins Protokoll (Anzahl neu, umbenannt, entfernt).
Der Editor ist `UiListEditor` (Umsortieren per Schaltflächen, Ansage in einer Live-Region).

**Module.** Nur Module mit `toggleable: true` lassen sich schalten (`module_not_toggleable` sonst).
Die Modulliste kommt aus der Registry `#gp/modules`.

**Protokoll.** Einträge enthalten nur IDs und Codes, keine Inhalte. Aktionscodes werden über
`audit.actions.<code>` übersetzt – jedes Modul liefert die Texte für seine eigenen Codes in seiner
`de.json`; ohne Übersetzung erscheint der Code.

## Code-Hinweise

- Services (`server/services/*`) nutzen nur explizite Imports und laufen ohne Nitro; Mailversand und
  Dateiablage übernimmt der Handler. Deshalb nutzen sie `recordAudit()` aus
  `layers/core/server/services/audit.ts` statt des Nitro-Helfers `writeAudit()`.
- Die beiden Endpunkte ohne Sitzung nutzen `definePublicHandler` aus dem Kern (Rate-Limit pro
  Adresse, Fehlerübersetzung).
- Tests: `tests/unit/admin-helpers.test.ts`, `tests/integration/admin.test.ts` (Rollen, Mandanten,
  kompletter Einladungs-Lebenszyklus gegen echtes PostgreSQL).

## Offene Punkte

- **Passwort-Reset-Oberfläche** („Passwort vergessen“ / neues Passwort setzen) – Better Auth und der
  Mailversand sind im Kern vorbereitet, Seiten fehlen.
- **2FA** (TOTP) und **SSO** über SAML/OIDC (Shibboleth, DFN-AAI).
- **Organisationswechsel** für Personen, die mehreren Organisationen angehören (derzeit gilt die
  älteste Mitgliedschaft bzw. das Cookie `gp_org`; eine Oberfläche dafür fehlt).
- **Eigene Domain** je Organisation und Branding der Anmeldeseite vor dem Login.
- **Dark-Mode-Branding** (Kontrastprüfung für helles und dunkles Theme).
- Mitglieder ganz entfernen und Personen löschen (DSGVO-Löschkonzept), Teamzuordnung bestehender
  Mitglieder ändern, Einladung erneut senden.
- E-Mail-Texte als Vorlagen mit i18n (derzeit `invitation-mail.ts`, nur Deutsch, nur Text).
- Rate-Limit der öffentlichen Endpunkte hinter einem Reverse Proxy: vertrauenswürdige
  `X-Forwarded-For`-Konfiguration fehlt, aktuell zählt die Adresse der direkten Verbindung.
- Upload-Größe wird über `Content-Length` und nach dem Einlesen geprüft; ein hartes Body-Limit am
  Proxy wird für den Betrieb empfohlen.
- Sitzungen einer deaktivierten Person bleiben technisch bestehen, haben aber keinen Zugriff mehr
  (403 `no_membership`); aktives Beenden der Sitzungen wäre sauberer.
- Die Dialoge, der Datei-Upload und die Farbvorschau sind per API und serverseitigem Rendering
  geprüft, aber noch nicht durch einen Browser-Test (Playwright) abgedeckt.
