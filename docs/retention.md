# Löschkonzept

> Generiert aus den Moduldefinitionen (`retention` in `layers/*/module.ts`) mit
> `pnpm docs:retention`. Nicht von Hand bearbeiten.

Jede Tabelle der Plattform hat einen Zweck und einen Löschweg. Ein Unit-Test
(`layers/core/tests/unit/retention.test.ts`) schlägt fehl, sobald eine Tabelle ohne Regel
hinzukommt. Fristen mit „automatisch“ setzt der tägliche Job `core.retention.purge` um
(3:30 Uhr, je Organisation in eigener Transaktion). Alles andere wird gelöscht, wenn der
übergeordnete Eintrag gelöscht wird (Fremdschlüssel mit Kaskade):

- **Gründungsteam:** Admins löschen archivierte Teams auf der Teamseite – mit allen Daten aller
  Module und den Dateien im Objektspeicher. Das Protokoll vermerkt die Löschung.
- **Konto:** Admins entfernen eine Person auf „Nutzer:innen“ (I9, ADR 0023). In dieser
  Organisation werden ihre eigenen Einträge gelöscht (Mitgliedschaft, Teamzuordnung,
  Einstellungen, KI-Gespräche); was sie geschrieben hat, bleibt ohne ihren Namen. Gehört sie
  danach keiner Organisation mehr an, wird ihr Konto gelöscht. Welche Spalten das betrifft,
  ergibt sich aus den Fremdschlüsseln auf `user` (Kaskade = löschen, sonst anonymisieren).
- **Organisation:** Löschen einer ganzen Organisation erfolgt durch den Betrieb (I8).

Die Fristen sind ein **Vorschlag** (O9) und vor dem Einsatz mit der oder dem
Datenschutzbeauftragten der Organisation abzustimmen. Personen erhalten Auskunft über ihre
Daten über die Datenauskunft (J3, `/admin/datenauskunft`).

## Automatische Löschung

| Tabelle               | Zweck                                                                                            | Frist                        |
| --------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------- |
| `session`             | Angemeldete Sitzungen                                                                            | 1 Monat nach Ablauf          |
| `verification`        | Tokens für Bestätigung und Passwort-Rücksetzung                                                  | 1 Monat nach Ablauf          |
| `invitation`          | Einladungen in die Organisation                                                                  | 3 Monate nach Ablauf         |
| `audit_log`           | Protokoll sicherheitsrelevanter Aktionen (nur Verweise, keine Inhalte)                           | 3 Jahre nach Anlage          |
| `ai_conversation`     | Gespräche mit dem KI-Assistenten                                                                 | 1 Jahr nach letzter Änderung |
| `ai_audit_log`        | Nachweis jeder Anfrage an ein KI-Modell (Zweck, Datenklassen, Anbieter; keine Inhalte)           | 2 Jahre nach Anlage          |
| `backup_run`          | Verlauf der Sicherungen (Zeitpunkt, Status, Größe; keine Inhalte)                                | 1 Jahr nach started_at       |
| `crm_digest_delivery` | Schutz vor doppeltem Versand des Wochenüberblicks                                                | 1 Jahr nach Anlage           |
| `platform_audit_log`  | Protokoll des Plattformbetriebs: Organisationen angelegt, umbenannt, gelöscht, Admins eingeladen | 3 Jahre nach Anlage          |

## Basis (Teams, Aufgaben)

| Tabelle                 | Zweck                                                                     | Gelöscht                             | Hinweis                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `organization`          | Organisation (Mandant): Name und Kennung                                  | mit der Organisation                 | Löschen der ganzen Organisation durch den Betrieb (Super-Admin, I8, offen); alle Tabellen hängen per Kaskade daran. |
| `organization_branding` | Logo, Primärfarbe, Impressum und Datenschutzerklärung                     | mit der Organisation                 | Admins ersetzen oder entfernen das Logo.                                                                            |
| `organization_module`   | Ein- und ausgeschaltete Module                                            | mit der Organisation                 |                                                                                                                     |
| `user`                  | Konto einer Person: Name und E-Mail-Adresse                               | mit dem Konto der Person             | Admins entfernen Personen (I9): Gehört die Person danach keiner Organisation mehr an, wird das Konto gelöscht.      |
| `account`               | Anmeldedaten (Passwort-Hash)                                              | mit dem Konto der Person             |                                                                                                                     |
| `two_factor`            | Zwei-Faktor-Anmeldung: Schlüssel der App und Backup-Codes (verschlüsselt) | mit dem Konto der Person             | Abschalten der Zwei-Faktor-Anmeldung löscht den Eintrag sofort.                                                     |
| `platform_operator`     | Wer die Plattform betreibt und Organisationen verwaltet (Super-Admin)     | mit dem Konto der Person             | Vergeben und entzogen nur auf dem Server (`pnpm platform:operator`).                                                |
| `session`               | Angemeldete Sitzungen                                                     | **automatisch 1 Monat nach Ablauf**  | Abmelden beendet die Sitzung sofort.                                                                                |
| `verification`          | Tokens für Bestätigung und Passwort-Rücksetzung                           | **automatisch 1 Monat nach Ablauf**  |                                                                                                                     |
| `membership`            | Rolle und Status einer Person in der Organisation                         | mit dem Konto der Person             | Admins deaktivieren Mitgliedschaften oder entfernen die Person ganz (I9).                                           |
| `invitation`            | Einladungen in die Organisation                                           | **automatisch 3 Monate nach Ablauf** | Admins widerrufen offene Einladungen.                                                                               |
| `audit_log`             | Protokoll sicherheitsrelevanter Aktionen (nur Verweise, keine Inhalte)    | **automatisch 3 Jahre nach Anlage**  |                                                                                                                     |
| `team`                  | Gründungsteam mit Stammdaten                                              | mit dem Gründungsteam                | Admins löschen archivierte Teams mit allen Daten und Dateien.                                                       |
| `team_member`           | Zugehörigkeit einer Person zu einem Team                                  | mit dem Gründungsteam                | Auch mit dem Konto.                                                                                                 |
| `team_module`           | Für ein Gründungsteam freigeschaltete Module                              | mit dem Gründungsteam                | Ausschalten löscht den Eintrag sofort.                                                                              |
| `team_phase`            | Betreuungsphasen der Organisation                                         | mit der Organisation                 |                                                                                                                     |
| `university`            | Hochschulen der Organisation                                              | mit der Organisation                 |                                                                                                                     |
| `task`                  | Aufgaben eines Teams                                                      | mit dem Gründungsteam                | Einzeln löschbar.                                                                                                   |
| `link`                  | Links zu Dateien an Teams und Aufgaben: Titel und Adresse, kein Inhalt    | mit dem übergeordneten Eintrag       | Gelöscht mit dem Team bzw. der Aufgabe; einzeln entfernbar (Gründer:innen nur eigene Links).                        |

## KI-Assistent

| Tabelle                 | Zweck                                                                                  | Gelöscht                                     | Hinweis                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `ai_settings`           | KI-Einstellungen der Organisation                                                      | mit der Organisation                         |                                                                                      |
| `ai_data_policy`        | Datenklassen-Matrix für KI-Anfragen                                                    | mit der Organisation                         |                                                                                      |
| `ai_team_consent`       | Freigaben eines Teams für den KI-Assistenten                                           | mit dem Gründungsteam                        |                                                                                      |
| `ai_conversation`       | Gespräche mit dem KI-Assistenten                                                       | **automatisch 1 Jahr nach letzter Änderung** | Auch mit dem Konto; die Nachrichten verschwinden mit dem Gespräch.                   |
| `ai_message`            | Nachrichten eines Gesprächs mit dem KI-Assistenten                                     | mit dem übergeordneten Eintrag               | Mit dem Gespräch.                                                                    |
| `ai_conversation_share` | Freigabe eines Gesprächs mit dem KI-Assistenten an Team oder Beratungsteam             | mit dem übergeordneten Eintrag               | Beim Widerruf, mit dem Gespräch und – bei einer Freigabe an ein Team – mit dem Team. |
| `ai_audit_log`          | Nachweis jeder Anfrage an ein KI-Modell (Zweck, Datenklassen, Anbieter; keine Inhalte) | **automatisch 2 Jahre nach Anlage**          |                                                                                      |

## Sicherungen

| Tabelle      | Zweck                                                             | Gelöscht                                 | Hinweis |
| ------------ | ----------------------------------------------------------------- | ---------------------------------------- | ------- |
| `backup_run` | Verlauf der Sicherungen (Zeitpunkt, Status, Größe; keine Inhalte) | **automatisch 1 Jahr nach `started_at`** |         |

## Business Model Canvas

| Tabelle          | Zweck                               | Gelöscht                       | Hinweis                           |
| ---------------- | ----------------------------------- | ------------------------------ | --------------------------------- |
| `canvas_board`   | Business Model Canvas eines Teams   | mit dem Gründungsteam          |                                   |
| `canvas_version` | Gespeicherte Versionen eines Canvas | mit dem übergeordneten Eintrag | Mit dem Canvas.                   |
| `canvas_comment` | Kommentare zu einem Canvas          | mit dem übergeordneten Eintrag | Mit dem Canvas; einzeln löschbar. |

## CRM Beratungsteam

| Tabelle                    | Zweck                                                              | Gelöscht                           | Hinweis                                                                        |
| -------------------------- | ------------------------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------ |
| `crm_note`                 | Interne Notizen des Beratungsteams zu einem Team                   | mit dem Gründungsteam              | Einzeln löschbar.                                                              |
| `crm_note_link`            | Links zu Dateien an internen Notizen, z. B. zum Gesprächsprotokoll | mit dem übergeordneten Eintrag     | Gelöscht mit der Notiz; einzeln entfernbar.                                    |
| `crm_appointment`          | Termine und Fristen                                                | mit dem Gründungsteam              | Einzeln löschbar; Termine ohne Team bleiben, bis das Beratungsteam sie löscht. |
| `crm_consultation_request` | Gesprächsanfragen eines Teams                                      | mit dem Gründungsteam              |                                                                                |
| `crm_calendar_feed`        | Persönlicher Kalender-Link (nur Hash des Tokens)                   | mit dem Konto der Person           | Nutzer:innen beenden den Link selbst.                                          |
| `crm_digest_delivery`      | Schutz vor doppeltem Versand des Wochenüberblicks                  | **automatisch 1 Jahr nach Anlage** |                                                                                |
| `crm_digest_opt_out`       | Abbestellung des Wochenüberblicks                                  | mit dem Konto der Person           |                                                                                |

## Preismodell und Finanzplanung

| Tabelle               | Zweck                          | Gelöscht              | Hinweis           |
| --------------------- | ------------------------------ | --------------------- | ----------------- |
| `finance_price_model` | Preiskalkulationen eines Teams | mit dem Gründungsteam | Einzeln löschbar. |
| `finance_plan`        | Finanzplanung eines Teams      | mit dem Gründungsteam |                   |
| `finance_line`        | Positionen der Finanzplanung   | mit dem Gründungsteam | Einzeln löschbar. |

## Schutzrechte

| Tabelle                | Zweck                                                    | Gelöscht                       | Hinweis                                                                                           |
| ---------------------- | -------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `ip_right`             | Schutzrechte eines Teams                                 | mit dem Gründungsteam          | Einzeln löschbar, mit Fristen und Dokumenten.                                                     |
| `ip_deadline`          | Fristen eines Schutzrechts                               | mit dem übergeordneten Eintrag | Mit dem Schutzrecht; einzeln löschbar.                                                            |
| `ip_deadline_reminder` | Schutz vor doppelten Fristerinnerungen                   | mit dem übergeordneten Eintrag | Mit der Frist.                                                                                    |
| `ip_document`          | Dokumente zu einem Schutzrecht (Datei im Objektspeicher) | mit dem übergeordneten Eintrag | Mit dem Schutzrecht; einzeln löschbar. Die Datei wird nach dem Löschen aus dem Speicher entfernt. |

## Wissensdatenbank

| Tabelle                  | Zweck                                                    | Gelöscht                       | Hinweis                                               |
| ------------------------ | -------------------------------------------------------- | ------------------------------ | ----------------------------------------------------- |
| `knowledge_category`     | Kategorien der Wissensdatenbank                          | mit der Organisation           | Einzeln löschbar.                                     |
| `knowledge_article`      | Artikel der Wissensdatenbank                             | mit der Organisation           | Einzeln löschbar.                                     |
| `knowledge_article_link` | Verweise eines Artikels                                  | mit dem übergeordneten Eintrag | Mit dem Artikel.                                      |
| `knowledge_chunk`        | Suchindex (Textabschnitte und Embeddings) eines Artikels | mit dem übergeordneten Eintrag | Mit dem Artikel; wird bei jeder Änderung neu erzeugt. |

## Kontakte (Mini-CRM der Teams)

| Tabelle          | Zweck                                        | Gelöscht                       | Hinweis                                                          |
| ---------------- | -------------------------------------------- | ------------------------------ | ---------------------------------------------------------------- |
| `leads_stage`    | Phasen der Kontaktpflege eines Teams         | mit dem Gründungsteam          |                                                                  |
| `leads_contact`  | Kontakte eines Teams (Name, E-Mail, Telefon) | mit dem Gründungsteam          | Einzeln löschbar; Hinweis auf veraltete Kontakte ist offen (C5). |
| `leads_activity` | Aktivitäten zu einem Kontakt                 | mit dem übergeordneten Eintrag | Mit dem Kontakt; einzeln löschbar.                               |

## News und Förderprogramme

| Tabelle       | Zweck                                        | Gelöscht              | Hinweis                                                                 |
| ------------- | -------------------------------------------- | --------------------- | ----------------------------------------------------------------------- |
| `news_source` | Nachrichtenquellen (Feeds)                   | mit der Organisation  | Einzeln löschbar.                                                       |
| `news_item`   | Abgerufene und kuratierte Meldungen          | mit der Organisation  | Einzeln löschbar; eine automatische Löschung alter Meldungen ist offen. |
| `news_share`  | Meldungen, die mit einem Team geteilt wurden | mit dem Gründungsteam | Mit der Meldung; einzeln löschbar.                                      |

## Plattformbetrieb (Super-Admin)

| Tabelle              | Zweck                                                                                            | Gelöscht                            | Hinweis                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------- |
| `platform_state`     | Zustand der ganzen Plattform: Wartungsmodus an oder aus (Umzug)                                  | mit dem übergeordneten Eintrag      | Genau eine Zeile für die ganze Plattform, ohne Personenbezug; sie bleibt bestehen. |
| `platform_audit_log` | Protokoll des Plattformbetriebs: Organisationen angelegt, umbenannt, gelöscht, Admins eingeladen | **automatisch 3 Jahre nach Anlage** | Bleibt nach dem Löschen einer Organisation erhalten (nur Kennungen und Anzahlen).  |

## Reifegrad (Readiness-Modell)

| Tabelle                | Zweck                                    | Gelöscht                       | Hinweis            |
| ---------------------- | ---------------------------------------- | ------------------------------ | ------------------ |
| `readiness_model`      | Readiness-Modell der Organisation        | mit der Organisation           |                    |
| `readiness_dimension`  | Dimensionen des Modells                  | mit dem übergeordneten Eintrag | Mit dem Modell.    |
| `readiness_level`      | Stufen einer Dimension                   | mit dem übergeordneten Eintrag | Mit der Dimension. |
| `readiness_round`      | Bewertungsrunden eines Teams             | mit dem Gründungsteam          |                    |
| `readiness_assessment` | Selbst- und Fremdbewertungen einer Runde | mit dem Gründungsteam          |                    |
| `readiness_rating`     | Einstufungen je Dimension                | mit dem übergeordneten Eintrag | Mit der Bewertung. |
| `readiness_suggestion` | Maßnahmen fürs nächste Level             | mit dem Gründungsteam          |                    |
