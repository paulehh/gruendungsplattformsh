# Changelog

Alle nennenswerten Änderungen an diesem Projekt. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
Versionierung nach [SemVer](https://semver.org/lang/de/).

## [0.1.0] – 2026-11-28 – Session 1: Fundament und Prototyp

### Hinzugefügt

- **Fundament:** pnpm-Workspace, Nuxt 4 mit einem Layer je Modul, Modul-Registry (Navigation, Rechte,
  Team-Reiter, Start-Widgets, Feature-Flags), Docker Compose (PostgreSQL mit pgvector, SeaweedFS, Mailpit).
- **Mandantentrennung:** `organization_id` und Row-Level-Security-Policy in jeder fachlichen Tabelle,
  unprivilegierte Laufzeit-Rolle, Org-Kontext pro Transaktion.
- **Anmeldung und Rechte:** Better Auth (E-Mail/Passwort, Sitzungen), eine deklarative Policy-Schicht für
  UI, API und KI-Assistent, generierte Rechte-Matrix.
- **Reifegrad (IRL):** Modell 6 × 9 je Organisation mit Admin-Maske, Bewertungsrunden, geführte Selbst-
  und Fremdbewertung, Vergleich (Radar, Dimension für Dimension, Tabelle), Verlauf, Vorschläge fürs
  nächste Level (regelbasiert und KI mit Quellen), Freigabe und Zuweisung als Aufgabe oder Meilenstein.
- **CRM Beratungsteam:** Gründungsteams als Tabelle (serverseitig sortiert, gefiltert, paginiert) und
  Kanban (Drag & Drop mit Alternative ohne Ziehen), Teamseite mit Reitern, Notizen, Termine, Kalender,
  Gesprächsanfragen.
- **Wissensdatenbank:** Artikel, Kategorien, Schlagwörter, deutsche Volltextsuche, Verknüpfung mit
  Reifegrad-Stufen, Import (JSON/CSV) mit Vorschau.
- **KI-Assistent:** Provider-Abstraktion (Demo-Modell, lokale OpenAI-kompatible Modelle, Mistral API,
  Claude API), Datenklassen-Matrix je Organisation und Modell, Opt-in je Team, Audit-Log je Anfrage,
  Chat mit Quellenangabe, regelbasierte Eskalation mit Gesprächsanfrage im CRM.
- **Administration:** Mitglieder und Rollen, Einladungen per E-Mail, Erscheinungsbild (Logo, Primärfarbe
  mit Kontrastprüfung, Impressum, Datenschutz), Modul-Schalter, Protokoll.
- **Platzhalter-Module** mit Datenmodell-Entwurf, Rechten, Navigation und Leerzustand: Schutzrechte,
  Business Model Canvas, Kontakte, Finanzen, News, Backup, Import/Export.
- **Sicherheit:** Content Security Policy ohne Inline-Skripte und -Styles (Nonce), CSRF-Prüfung,
  Rate-Limits für Anmeldung und KI, Audit-Protokoll, strukturierte Logs.
- **Tests:** 127 Unit-Tests, 107 Integrationstests gegen echtes PostgreSQL, 11 End-to-End-Tests gegen den
  Produktions-Build mit axe-Prüfungen und Kontrolle auf Fremd-Requests.
- **Betrieb:** Dockerfile, Healthcheck, Backup- und Restore-Skripte.
- **Dokumentation:** `AGENTS.md`, `BACKLOG.md`, zwölf ADRs, Domänenmodell, Rechte-Matrix, Session-Protokoll.
