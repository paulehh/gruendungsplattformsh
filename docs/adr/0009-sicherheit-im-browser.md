# ADR 0009: Sicherheit im Browser: CSP, keine CDNs, CSRF, Rate-Limits

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Keine Drittanbieter-Requests im Browser (DSGVO), Schutz gegen XSS und CSRF, Begrenzung von
Anmeldeversuchen und KI-Aufrufen.

## Entscheidung

- Eine Server-Middleware setzt für jede Antwort eine **Content Security Policy** mit
  `default-src 'self'`: Skripte nur vom eigenen Ursprung plus Nonce für die von Nuxt eingebetteten
  Skripte, Styles nur als Dateien (`features.inlineStyles: false`), keine Frames, `form-action 'self'`.
  Im Entwicklungsmodus ist die CSP für Vite gelockert, blockiert aber weiterhin fremde Ursprünge.
- **CSRF:** Schreibende API-Aufrufe müssen vom eigenen Ursprung kommen (Prüfung von `Origin` bzw.
  `Sec-Fetch-Site`); Better Auth schützt seine eigenen Endpunkte.
- **Rate-Limits:** Anmeldung über Better Auth, KI-Aufrufe und öffentliche Einladungs-Endpunkte über
  einen einfachen Zähler im Speicher.
- Alle Assets kommen aus npm; Nuxt-Telemetrie und Devtools sind aus.
- Ein End-to-End-Test prüft die CSP-Kopfzeile am Produktions-Build und bricht ab, sobald irgendeine
  Anfrage den eigenen Ursprung verlässt.

## Alternativen

- Das Modul `nuxt-security`: deckt mehr ab, bringt aber eigene Voreinstellungen mit, die mit der
  schlanken Lösung kollidieren können. Erneut prüfen, wenn mehr Kopfzeilen oder ein verteilter
  Rate-Limiter gebraucht werden.
- CSP mit `'unsafe-inline'` für Styles: bequemer, aber schwächer.

## Konsequenzen

- Bibliotheken, die Styles zur Laufzeit einfügen, scheiden aus oder brauchen einen Nonce.
- Die Zähler für Rate-Limits gelten je App-Instanz (M2).
- HSTS wird nur gesetzt, wenn `APP_URL` mit `https://` beginnt.
