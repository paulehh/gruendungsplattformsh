# ADR 0004: Authentifizierung mit Better Auth, eigene Mitgliedschaften

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Gebraucht werden selbst gehostete Anmeldung mit E-Mail/Passwort, Sitzungen und Einladungen sowie
ein Weg zu 2FA und SSO (OIDC, SAML, Shibboleth). Rollen und Teamzugehörigkeit sind fachlich und
hängen an der Mandantentrennung.

## Entscheidung

- **Better Auth** übernimmt Identität: Nutzer, Passwort-Hash, Sitzungen, Rate-Limit der Anmeldung.
  Die Tabellen sind von Hand in Drizzle modelliert (UUID-Schlüssel).
- **Mitgliedschaften, Rollen, Einladungen und Teamzugehörigkeit sind eigene Tabellen** mit RLS – nicht
  das Organisations-Plugin von Better Auth. So bleiben Mandantenlogik und Policy-Schicht in unserer Hand.
- Selbstregistrierung ist abgeschaltet; Konten entstehen nur durch Einladung. Einladungstoken werden
  nur als Hash gespeichert, gelten sieben Tage und einmalig.
- Telemetrie von Better Auth ist deaktiviert.

## Alternativen

- Organisations-Plugin von Better Auth: schneller, aber eigenes Schema und Rechte-Modell neben unserem.
- Keycloak oder ein anderer Identity-Provider: sinnvoll für SSO, zu schwer für den Start; bleibt als
  Anbindung über OIDC möglich.
- Lucia oder Eigenbau: mehr Aufwand ohne Mehrwert.

## Konsequenzen

- 2FA, OIDC und SAML lassen sich über Plugins ergänzen (I5, I6).
- Passwort-Reset ist serverseitig angelegt, die Seiten fehlen (I4).
- Eine Person kann mehreren Organisationen angehören; der Wechsel in der Oberfläche fehlt (I7).
