# Fachliches Glossar und Datenmodell

Stand: Session 5. Bei jedem neuen Modul ergänzen.

## Glossar

| Begriff (UI)                  | Im Code                                      | Bedeutung                                                                                                                                                                    |
| ----------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Organisation**              | `organization`                               | Mandant: ein Gründungszentrum bzw. eine Hochschuleinheit mit strikt getrenntem Datenbereich, eigenem Erscheinungsbild und eigenen Einstellungen.                             |
| **Hochschule**                | `university`                                 | Hochschule, aus der ein Gründungsteam stammt. Ein Datensatz im CRM – **kein** Mandant. Beratungsteams betreuen auch Teams anderer Hochschulen.                               |
| **Beratungsteam**             | Rollen `advisor`, `admin`                    | Projektmanager:innen bzw. Gründungsberater:innen einer Organisation. Sehen alles innerhalb der eigenen Organisation.                                                         |
| **Administrator:in**          | Rolle `admin`                                | Verwaltet Nutzer:innen, Erscheinungsbild, Module und KI-Einstellungen. Gehört derzeit zum Beratungsteam.                                                                     |
| **Gründungsteam**, Team       | `team`, `team_member`                        | Ein Gründungsvorhaben mit seinen Mitgliedern. Gründer:innen kommen per Einladung oder später über die Teamseite hinzu.                                                       |
| **Gründer:in**                | Rolle `founder`                              | Mitglied eines Gründungsteams. Sieht nur das eigene Team.                                                                                                                    |
| **Mitgliedschaft**            | `membership`                                 | Zugehörigkeit einer Person zu einer Organisation mit Rolle und Status. Eine Person kann mehreren Organisationen angehören.                                                   |
| **Einladung**                 | `invitation`                                 | Einmaliger Link, über den ein Konto mit Rolle (und optional Team) entsteht.                                                                                                  |
| **Plattformbetrieb**          | `platform_operator`, Layer `platform`        | Betreiber:innen der Plattform: legen Organisationen an, benennen sie um, laden Admins ein und löschen Organisationen. Keine Mitglieder, kein Einblick in Inhalte.            |
| **Zwei-Faktor-Anmeldung**     | `two_factor`, `user.two_factor_enabled`      | Code aus einer Authenticator-App (TOTP) zusätzlich zum Passwort; zehn Backup-Codes. Pflicht im Plattformbetrieb.                                                             |
| **Module je Team**, Basis     | `team_module`, `teamToggleable`              | Zusatzmodule (Canvas, Kontakte, Finanzen, Schutzrechte, KI-Assistent, News) schaltet die Beratung je Team frei; die Basis sieht jedes Team.                                  |
| **Betreuungsphase**           | `team_phase`                                 | Spalte des Kanban-Boards, je Organisation konfigurierbar.                                                                                                                    |
| **Aufgabe**, **Meilenstein**  | `task` (`kind`)                              | Arbeitspaket. Sichtbarkeit `team` (fürs Team) oder `advisors` (intern). Herkunft: manuell, aus einem Reifegrad-Vorschlag oder vom Assistenten.                               |
| **Link zu einer Datei**       | `link`, `crm_note_link`                      | Titel und `https:`-Adresse einer Datei anderswo (z. B. Nextcloud) an Team, Aufgabe oder Notiz. Die Plattform ruft nichts ab.                                                 |
| **Reifegrad**, IRL            | Modul `readiness`                            | Mehrdimensionales Reifegradmodell (Innovation Readiness Level). Im Code neutral „Readiness-Modell“.                                                                          |
| **Reifegrad-Modell**          | `readiness_model`                            | Dimensionen, Stufen und Kriterien einer Organisation.                                                                                                                        |
| **Dimension**                 | `readiness_dimension`                        | Betrachtungsachse, z. B. Kund:innen und Markt, Technologie, Geschäftsmodell, Schutzrechte, Team, Finanzierung. Hat einen stabilen Schlüssel (`customer`, …).                 |
| **Stufe**, Level              | `readiness_level`                            | Stufe 1–9 einer Dimension mit Titel, Beschreibung und Kriterien.                                                                                                             |
| **Kriterium**                 | `readiness_level.criteria`                   | Was erfüllt sein muss, um eine Stufe erreicht zu haben. Aus den Kriterien der nächsten Stufe entstehen Vorschläge.                                                           |
| **Bewertungsrunde**           | `readiness_round`                            | Ein Durchgang für ein Team: eine Selbst- und eine Fremdbewertung, die verglichen werden. Schließt automatisch, wenn beide abgegeben sind.                                    |
| **Selbstbewertung**           | `readiness_assessment` (`kind = self`)       | Einschätzung des Gründungsteams je Dimension mit Begründung und Belegen.                                                                                                     |
| **Fremdbewertung**            | `readiness_assessment` (`kind = external`)   | Einschätzung des Beratungsteams. Maßgeblich für Vorschläge und Übersichten.                                                                                                  |
| **Abweichung**                | `shared/logic.ts`                            | Differenz zwischen Selbst- und Fremdbewertung; ab zwei Stufen „deutlich“.                                                                                                    |
| **Vorschlag**                 | `readiness_suggestion`                       | Maßnahme fürs nächste Level, regelbasiert oder von der KI (mit Quelle). Status: Vorschlag → freigegeben / abgelehnt → als Aufgabe zugewiesen.                                |
| **Notiz**                     | `crm_note`                                   | Interne Notiz des Beratungsteams zu einem Team. Für Gründer:innen unsichtbar.                                                                                                |
| **Termin**                    | `crm_appointment`                            | Beratungstermin, Frist oder Veranstaltung; optional für das Team sichtbar.                                                                                                   |
| **Gesprächsanfrage**          | `crm_consultation_request`                   | Bitte um ein Beratungsgespräch – vom Team gestellt oder vom Assistenten bei einer Eskalation erzeugt. Erzeugt eine interne Aufgabe.                                          |
| **Wissensdatenbank**          | Modul `knowledge`                            | Artikel, Vorlagen, Checklisten und Links; Grundlage für Suche und Assistent.                                                                                                 |
| **Spickzettel**               | `knowledge_article` (`type = faq`)           | Kurze Fragen und Antworten des Beratungsteams (FAQ). Nur Beratungsteam; der Assistent findet sie für das Beratungsteam.                                                      |
| **Abschnitt**                 | `knowledge_chunk`                            | Teilstück eines Artikels für den Abruf durch den Assistenten (RAG).                                                                                                          |
| **KI-Assistent**              | Modul `assistant`                            | Chat auf Basis der Wissensdatenbank; arbeitet immer im Namen einer konkreten Person.                                                                                         |
| **Modell**, Provider          | `ProviderId`                                 | Wer die Antworten erzeugt: Demo-Modell, lokales Modell, Mistral API, Claude API.                                                                                             |
| **Datenklasse**               | `DataClass`                                  | Einstufung von Kontextdaten: Wissensdatenbank, Teaminterna, personenbezogen, Finanzdaten, Schutzrechte/vertraulich.                                                          |
| **Datenfreigabe**, Opt-in     | `ai_team_consent`                            | Entscheidung eines Teams, welche seiner Bereiche der Assistent nutzen darf (Reifegrad, Aufgaben, Schutzrechte, Beratungsgespräche).                                          |
| **Eskalation**, Übergabe      | `shared/escalation.ts`                       | Der Assistent erkennt seine Grenzen und gibt an das Beratungsteam weiter.                                                                                                    |
| **Team-Briefing**             | `server/services/briefing.ts`                | KI-Zusammenfassung eines Teams mit Vorschlägen für das nächste Gespräch; nur für das Beratungsteam, nur aus freigegebenen Daten, nicht gespeichert.                          |
| **Embedding**, Vektor         | `knowledge_chunk.embedding`                  | Zahlenvektor eines Abschnitts für die semantische Suche; gilt nur für das Modell, das ihn berechnet hat (`embedding_model`).                                                 |
| **KI-Audit-Log**              | `ai_audit_log`                               | Protokoll jeder Anfrage an ein Modell – ohne Inhalte.                                                                                                                        |
| **Pseudonymisierung**         | `shared/pseudonym.ts`                        | Ersatz von Namen der Mitglieder, E-Mail-Adressen und Telefonnummern durch Platzhalter (`[Person 1]`) vor externen Modellen; Rückübersetzung nur lokal.                       |
| **Wochenüberblick**, Digest   | `crm_digest_delivery`, `/wochenueberblick`   | Montägliche Übersicht für Admins und Berater:innen: Fortschritt, Stillstand, offene Anfragen, Kommendes. Die Mail nennt nur Zahlen.                                          |
| **Stillstand**                | `shared/digest.ts`                           | Ein Team ohne erfasste Aktivität seit 21 Tagen (bzw. seit Anlage, wenn es noch keine gab).                                                                                   |
| **Digest-Quelle**             | `registerDigestSource()`                     | Erweiterungspunkt des CRM: Module melden Fortschritt je Team und letzte Aktivität für den Wochenüberblick.                                                                   |
| **Protokoll**                 | `audit_log`                                  | Protokoll sicherheitsrelevanter Aktionen (Rollen, Einladungen, Erscheinungsbild, Einstellungen).                                                                             |
| **Business Model Canvas**     | `canvas_board`                               | Geschäftsmodell eines Teams auf einer Seite: neun Felder mit Notizen. Ein Canvas je Team und Vorlage; nur das Team bearbeitet.                                               |
| **Notiz** (im Canvas)         | Yjs-Map `notes`                              | Notizzettel in einem Feld des Canvas (höchstens 500 Zeichen, 40 je Feld). Reihenfolge über einen Bruch-Index (`position`).                                                   |
| **Version** (im Canvas)       | `canvas_version`                             | Benannter Schnappschuss des Canvas. Vor jeder Wiederherstellung wird der aktuelle Stand automatisch als Version gesichert.                                                   |
| **Kommentar** (im Canvas)     | `canvas_comment`                             | Anmerkung des Beratungsteams zu einem Feld; beide Seiten können ihn als erledigt markieren.                                                                                  |
| **Raum**, Live-Sitzung        | `server/services/rooms.ts`                   | Gemeinsames Dokument aller Personen, die ein Canvas gerade geöffnet haben (WebSocket).                                                                                       |
| **Modul**                     | `layers/<id>`, `organization_module`         | Fachlicher Baustein der Plattform; je Organisation ein- und ausschaltbar.                                                                                                    |
| **Schutzrecht**               | `ip_right`                                   | Patent, Gebrauchsmuster, Marke oder Design eines Teams – auch als Idee vor der Anmeldung. Aktiv sind angemeldete, offengelegte und erteilte Schutzrechte.                    |
| **Frist** (Schutzrecht)       | `ip_deadline`                                | Datum, bis zu dem etwas beim Amt geschehen muss (Prioritätsjahr, Prüfungsantrag, Verlängerung …), mit Erinnerungsstufen in Tagen vorher.                                     |
| **Erinnerungsstufe**          | `ip_deadline_reminder`                       | Eine versandte Erinnerung („7 Tage vorher“); jede Stufe geht je Frist höchstens einmal hinaus.                                                                               |
| **Typische Frist**            | `suggestDeadlines()`                         | Aus Anmelde- oder Prioritätstag berechneter Vorschlag; nur Orientierung, wird erst durch Übernehmen zur Frist.                                                               |
| **FTO-Notizen**               | `ip_right.fto_notes`                         | Notizen zur Handlungsfreiheit (Freedom to operate): welche Rechte Dritter das Vorhaben berühren könnten.                                                                     |
| **Kalender-Abo**              | `crm_calendar_feed`                          | Persönlicher geheimer Link, über den Kalender-Apps Termine und Fristen abrufen. Gespeichert ist nur der Hash.                                                                |
| **Kalenderquelle**            | `registerCalendarSource()`                   | Erweiterungspunkt des CRM: Module zeigen eigene Daten (z. B. Fristen) im Kalender und im Abo.                                                                                |
| **Hintergrundjob**            | `registerJob()`, Schema `pgboss`             | Arbeit außerhalb einer Anfrage, z. B. die tägliche Fristenerinnerung; wiederholt sich bei Fehlern.                                                                           |
| **Quelle** (News)             | `news_source`                                | Feed (RSS/Atom) oder Webseite ohne Feed, die der Server dreimal täglich abruft. Bei Webseiten wird jeder neu hinzukommende Link eine Meldung.                                |
| **Meldung** (News)            | `news_item`                                  | Förderprogramm, Wettbewerb oder Ausschreibung aus einer Quelle oder von Hand erfasst: Titel, Link, kurzer Auszug, Zusammenfassung, Frist. Nie der Volltext.                  |
| **Kuratieren**                | `news_item.status`                           | Eine neue Meldung übernehmen oder verwerfen. Nur übernommene Meldungen gehen an Teams und in den Kalender.                                                                   |
| **Förderhinweis**             | `news_share`                                 | An ein Gründungsteam weitergeleitete Meldung mit einem Hinweis des Beratungsteams; das Team sieht sie auf der Startseite und unter „News“.                                   |
| **Kontakt** (Mini-CRM)        | `leads_contact`                              | Person oder Organisation, mit der ein Gründungsteam über sein Vorhaben spricht: Kund:in, Partner, Investor:in. Personenbezogene Daten Dritter.                               |
| **Pipeline**, Phase           | `leads_stage`                                | Eigene Phasen eines Gründungsteams (Spalten seines Kanbans), z. B. Erstkontakt → Angebot → Gewonnen. Ein Kontakt steht in höchstens einer Phase.                             |
| **Aktivität**                 | `leads_activity`                             | Telefonat, Treffen, E-Mail oder Notiz zu einem Kontakt mit Datum; dazu je Kontakt ein „nächster Schritt“ mit Fälligkeit.                                                     |
| **Kalkulation** (Preismodell) | `finance_price_model`                        | Preis eines Produkts oder einer Leistung: variable Kosten je Einheit, Aufschlag, Marge oder fester Preis, Umsatzsteuer, Fixkosten und Annahmen.                              |
| **Finanzplanung**             | `finance_plan`                               | Plan eines Teams ab einem Startmonat über 36, 48 oder 60 Monate mit Anfangsbestand; höchstens einer je Team.                                                                 |
| **Position**                  | `finance_line`                               | Umsatz, Kosten, Investition oder Finanzierung mit der Regel, wie ihre Monatswerte entstehen (gleichbleibend, einmalig, Menge × Preis, einzeln eingegeben).                   |
| **Szenario**                  | `finance_plan.scenarios`                     | Basis, vorsichtig, optimistisch. Vorsichtig und optimistisch ändern die Basis um Umsatz in %, Kosten in % und eine Verzögerung des Markteintritts.                           |
| **Kapitalbedarf**             | `projectPlan().kpis.capitalNeed`             | Tiefster Stand von Ergebnis minus Investitionen, aufsummiert seit Planbeginn – was ohne Anfangsbestand und Finanzierung fehlen würde.                                        |
| **Finanzierungslücke**        | `projectPlan().kpis.fundingGap`              | Betrag, um den der Kontostand mit Anfangsbestand und geplanter Finanzierung im schlechtesten Monat unter null fällt.                                                         |
| **Datenauskunft**             | `/admin/datenauskunft`                       | Alle Daten über eine Person aus allen Modulen als ZIP nach Art. 15 DSGVO; erstellen nur Admins, jede Auskunft steht im Protokoll.                                            |
| **Datenpaket**                | `/datenexport`                               | Alles über ein Gründungsteam, was die Person lesen darf, als ZIP (Excel, JSON, CSV, Dateien).                                                                                |
| **Löschregel**                | `retention` in `module.ts`                   | Zweck und Löschweg einer Tabelle: mit Team, Konto, übergeordnetem Eintrag, Organisation oder automatisch nach einer Frist.                                                   |
| **Sicherungslauf**            | `backup_run`                                 | Eine nächtliche Sicherung von Datenbank und Dateien aller Organisationen mit Status, Größe und Verschlüsselung.                                                              |
| **Sprache**, Standardsprache  | `user.locale`, `organization.default_locale` | Sprache der Oberfläche, der E-Mails und der Antworten des Assistenten (Deutsch, britisches Englisch). Ohne eigene Wahl gilt die Standardsprache der Organisation (ADR 0028). |

### Englische Begriffe (M7)

Die `en.json` der Layer verwenden britisches Englisch, „you“ statt Du-Form und keine Genderformen.
Feste Übersetzungen:

| Deutsch                     | Englisch                   | Deutsch               | Englisch             |
| --------------------------- | -------------------------- | --------------------- | -------------------- |
| Gründungsplattform          | Startup Platform           | Organisation          | organisation         |
| Beratungsteam               | advisory team              | Berater:in            | advisor              |
| Gründungsteam               | startup team               | Gründer:in            | founder              |
| Hochschule                  | university                 | Einladung             | invitation           |
| Betreuungsphase             | support phase              | Plattformbetrieb      | platform operations  |
| Reifegrad, Reifegrad-Modell | readiness, readiness model | Stufe                 | level                |
| Selbstbewertung             | self-assessment            | Fremdbewertung        | external assessment  |
| Abweichung                  | gap                        | Vorschlag, freigeben  | suggestion, approve  |
| Termin, Frist               | appointment, deadline      | Gesprächsanfrage      | consultation request |
| Wissensdatenbank            | knowledge base             | Wochenüberblick       | weekly overview      |
| Schutzrechte                | IP rights                  | Förderprogramm        | funding programme    |
| Datenauskunft               | subject access request     | Löschkonzept          | deletion policy      |
| Erscheinungsbild            | branding                   | Zwei-Faktor-Anmeldung | two-factor sign-in   |
| Modul einschalten           | switch a module on         | Basismodul            | core module          |
| Link zu einer Datei         | link to a file             | Notiz (intern)        | note (internal)      |
| Spickzettel                 | cheat sheet                | Frage und Antwort     | question and answer  |

## Datenmodell (umgesetzt)

63 Tabellen (dazu die Tabellen der Job-Warteschlange im Schema `pgboss`). Alle außer den globalen
Tabellen (Identität: `user`, `session`, `account`, `verification`, `two_factor`; Plattform:
`platform_operator`, `platform_audit_log`, `platform_state`, `backup_run`) tragen `organization_id` und eine
Row-Level-Security-Policy; diese Spalte ist im Diagramm weggelassen.

```mermaid
erDiagram
  USER ||--o{ SESSION : "meldet sich an"
  USER ||--o{ ACCOUNT : "hat Zugang"
  ORGANIZATION ||--|| ORGANIZATION_BRANDING : "Erscheinungsbild"
  ORGANIZATION ||--o{ ORGANIZATION_MODULE : "Modul-Schalter"
  ORGANIZATION ||--o{ MEMBERSHIP : hat
  USER ||--o{ MEMBERSHIP : "ist Mitglied"
  ORGANIZATION ||--o{ INVITATION : "lädt ein"
  ORGANIZATION ||--o{ UNIVERSITY : kennt
  ORGANIZATION ||--o{ TEAM_PHASE : "Betreuungsphasen"
  ORGANIZATION ||--o{ TEAM : betreut
  UNIVERSITY ||--o{ TEAM : "Herkunft"
  TEAM_PHASE ||--o{ TEAM : "Phase"
  TEAM ||--o{ TEAM_MEMBER : besteht_aus
  TEAM ||--o{ TEAM_MODULE : "freigeschaltete Module"
  USER ||--o{ TEAM_MEMBER : "gehört zu"
  TEAM ||--o{ TASK : "Aufgaben"
  TEAM ||--o{ LINK : "Links zu Dateien"
  TASK ||--o{ LINK : "Links zu Dateien"
  ORGANIZATION ||--o{ AUDIT_LOG : protokolliert

  ORGANIZATION ||--o{ READINESS_MODEL : "eigenes Modell"
  READINESS_MODEL ||--|{ READINESS_DIMENSION : "6 Dimensionen"
  READINESS_DIMENSION ||--|{ READINESS_LEVEL : "9 Stufen"
  TEAM ||--o{ READINESS_ROUND : "Bewertungsrunden"
  READINESS_ROUND ||--o{ READINESS_ASSESSMENT : "Selbst / Fremd"
  READINESS_ASSESSMENT ||--o{ READINESS_RATING : "je Dimension"
  READINESS_DIMENSION ||--o{ READINESS_RATING : bewertet
  READINESS_ROUND ||--o{ READINESS_SUGGESTION : "Vorschläge"
  READINESS_SUGGESTION |o--o| TASK : "wird zu"

  TEAM ||--o{ CRM_NOTE : "Notizen"
  CRM_NOTE ||--o{ CRM_NOTE_LINK : "Links zu Dateien"
  TEAM ||--o{ CRM_APPOINTMENT : "Termine"
  TEAM ||--o{ CRM_CONSULTATION_REQUEST : "Gesprächsanfragen"
  CRM_CONSULTATION_REQUEST |o--o| TASK : "interne Aufgabe"
  USER ||--o{ CRM_CALENDAR_FEED : "Kalender-Abo"
  USER ||--o{ CRM_DIGEST_DELIVERY : "Wochenüberblick versandt"
  USER ||--o| CRM_DIGEST_OPT_OUT : "Mail abbestellt"

  KNOWLEDGE_CATEGORY ||--o{ KNOWLEDGE_ARTICLE : ordnet
  KNOWLEDGE_ARTICLE ||--o{ KNOWLEDGE_ARTICLE_LINK : "Bezug zu Stufen"
  KNOWLEDGE_ARTICLE ||--o{ KNOWLEDGE_CHUNK : "Abschnitte"

  ORGANIZATION ||--o| AI_SETTINGS : "gewähltes Modell"
  ORGANIZATION ||--o{ AI_DATA_POLICY : "Datenklassen-Matrix"
  TEAM ||--o{ AI_TEAM_CONSENT : "Datenfreigabe"
  USER ||--o{ AI_CONVERSATION : "private Unterhaltung"
  AI_CONVERSATION ||--o{ AI_MESSAGE : enthält
  AI_CONVERSATION ||--o{ AI_CONVERSATION_SHARE : "geteilt mit Team/Beratung"
  ORGANIZATION ||--o{ AI_AUDIT_LOG : protokolliert
  TEAM ||--o{ CANVAS_BOARD : hat
  CANVAS_BOARD ||--o{ CANVAS_VERSION : Versionen
  CANVAS_BOARD ||--o{ CANVAS_COMMENT : Kommentare
  TEAM ||--o{ IP_RIGHT : Schutzrechte
  IP_RIGHT ||--o{ IP_DEADLINE : Fristen
  IP_DEADLINE ||--o{ IP_DEADLINE_REMINDER : "versandte Stufen"
  IP_RIGHT ||--o{ IP_DOCUMENT : Dokumente
  ORGANIZATION ||--o{ NEWS_SOURCE : "News-Quellen"
  NEWS_SOURCE ||--o{ NEWS_ITEM : liefert
  NEWS_ITEM ||--o{ NEWS_SHARE : "weitergeleitet an"
  TEAM ||--o{ NEWS_SHARE : "Förderhinweise"
  TEAM ||--o{ LEADS_STAGE : "Pipeline"
  TEAM ||--o{ LEADS_CONTACT : Kontakte
  LEADS_STAGE ||--o{ LEADS_CONTACT : "Phase"
  LEADS_CONTACT ||--o{ LEADS_ACTIVITY : "Aktivitäten"

  TEAM { uuid id text name text tagline uuid phase_id uuid university_id enum status }
  TASK { text title enum kind enum audience enum status date due_date text source_type }
  MEMBERSHIP { enum role enum status }
  READINESS_ROUND { text title enum status timestamptz closed_at }
  READINESS_ASSESSMENT { enum kind enum status timestamptz submitted_at }
  READINESS_RATING { int level text rationale text evidence }
  READINESS_SUGGESTION { int target_level enum source enum status jsonb sources }
  KNOWLEDGE_ARTICLE { text title text slug enum type enum status enum audience tsvector search }
  KNOWLEDGE_ARTICLE_LINK { text dimension_key int level_min int level_max }
  KNOWLEDGE_CHUNK { text content vector embedding text embedding_model }
  CANVAS_BOARD { enum kind bytea state jsonb content int note_count int revision }
  CANVAS_VERSION { text name enum source jsonb snapshot int note_count }
  CANVAS_COMMENT { text field text body timestamptz resolved_at }
  IP_RIGHT { enum kind enum status text title text application_number date filing_date date priority_date numeric costs_total text fto_notes }
  IP_DEADLINE { text title date due_date int_array reminder_days boolean done }
  IP_DOCUMENT { text name text file_key text mime int size_bytes }
  CRM_CALENDAR_FEED { text token_hash timestamptz last_used_at }
  CRM_DIGEST_DELIVERY { text week timestamptz created_at }
  NEWS_SOURCE { text name text url enum kind text link_filter boolean active text_array known_links text last_status }
  NEWS_ITEM { text title text url text excerpt text summary date deadline enum status }
  NEWS_SHARE { text note timestamptz shared_at }
  LEADS_STAGE { text name int position }
  LEADS_CONTACT { text name text company text role text email text phone enum kind int position text next_step date next_step_on text notes }
  LEADS_ACTIVITY { enum kind text body date happened_on }
  FINANCE_PRICE_MODEL { text name text unit jsonb cost_items enum method int rate_bp bigint price_cents int vat_bp bigint fixed_costs_cents jsonb assumptions }
  FINANCE_PLAN { text start_month int months bigint opening_balance_cents jsonb scenarios }
  FINANCE_LINE { enum kind text label int position jsonb source text note }
  AI_SETTINGS { text provider_id text embedding_provider_id boolean pseudonymize }
  AI_AUDIT_LOG { text purpose text provider_id text_array data_classes text_array blocked_data_classes jsonb record_refs enum status boolean pseudonymized boolean consent_waived }
```

Hinweise:

- Die Verknüpfung Wissensdatenbank ↔ Reifegrad läuft lose über den **Schlüssel der Dimension**
  (`dimension_key`), nicht über einen Fremdschlüssel – die Wissensdatenbank kennt das Reifegrad-Modul nicht.
- `task.source_type`/`source_id` zeigen auf die Herkunft (Vorschlag, Gesprächsanfrage), ebenfalls ohne
  Fremdschlüssel, damit der Kern keine Module kennt.
- Identität (`user`, `session`, `account`, `verification`) gehört Better Auth und ist global.
- **Canvas:** Maßgeblich ist der Yjs-Zustand `canvas_board.state`; `content` (JSON) ist eine daraus
  abgeleitete Ansicht für Listen, Versionen, Vergleich und Server-Rendering. `canvas_comment.field` ist
  der Schlüssel des Feldes (Text, kein Fremdschlüssel), damit spätere Vorlagen eigene Felder haben können.
- **Schutzrechte im Reifegrad:** Der Hinweis erscheint bei der Dimension mit dem Schlüssel `ip` – wie
  bei der Wissensdatenbank lose über den Schlüssel, ohne Fremdschlüssel.
- **Finanzplanung:** Gespeichert werden Regeln, keine Monatswerte; `projectPlan` (`layers/finance/shared/plan.ts`)
  berechnet sie im Browser und für den Export gleich (ADR 0020). Beträge in ganzen Cent, Sätze in
  Basispunkten.
- **Kalender-Abo:** `crm_calendar_feed` hat neben der Mandanten-Policy eine zweite, die ohne
  Mandantenkontext genau die Zeile mit dem gesuchten Token-Hash freigibt (ADR 0014).
- **Löschkonzept:** Jede Tabelle hat in `module.ts` eine Löschregel (`docs/retention.md`, ADR 0022).
  Alle Fachtabellen hängen per Kaskade am Team oder an der Organisation; Dateien nennt
  `registerTeamFileSource`.
- **Sicherungen:** `backup_run` ist plattformweit (keine Organisation, keine RLS) und wird vom
  Sicherungsskript als Owner geschrieben, von der Anwendung nur gelesen.
- **Exporte** speichern nichts: Datenauskunft, Datenpaket und Listen entstehen bei der Anfrage
  (ADR 0021); nur der Download steht im Protokoll.

## Datenmodell (Entwürfe für geplante Module)

Derzeit gibt es keine Entwürfe: `transfer` und `backup` sind seit Session 7 aktiv. Neue Entwürfe liegen
typgeprüft ohne Migration in `layers/<modul>/server/db/schema.draft.ts`, mit ER-Diagramm im README.

## Fachliche Regeln, die leicht übersehen werden

1. Eine Bewertungsrunde hat höchstens eine Selbst- und eine Fremdbewertung; je Team gibt es höchstens
   eine offene Runde.
2. Abgegebene Bewertungen sind unveränderlich. Eine neue Einschätzung braucht eine neue Runde.
3. Das Team sieht die Fremdbewertung erst nach eigener Abgabe (unbeeinflusste Selbsteinschätzung).
4. Für Vorschläge und Übersichten zählt die Fremdbewertung; fehlt sie, die Selbstbewertung.
5. KI-Empfehlungen werden nur mit mindestens einer Quelle aus der Wissensdatenbank übernommen.
6. Eine Eskalation des Assistenten erzeugt je Unterhaltung und Grund höchstens eine Gesprächsanfrage.
7. Unterhaltungen mit dem Assistenten sind privat – auch gegenüber Admins –, bis die Person, die sie
   führt, sie teilt: lesend mit dem eigenen Team oder dem Beratungsteam, nur wenn jede bisherige
   Antwort allein auf Angaben beruht, die dieser Kreis ohnehin sehen darf. Solange geteilt ist, nutzt
   der Assistent nur solche Angaben (ADR 0026).
8. Das Canvas bearbeitet nur das Team selbst; das Beratungsteam liest und kommentiert. Kommentare als
   erledigt markieren dürfen beide Seiten, löschen nur das Beratungsteam.
9. Eine Wiederherstellung überschreibt nichts unwiederbringlich: der vorherige Stand wird vorher als
   Version „Vor Wiederherstellung von …“ gesichert.
10. Gleichzeitige Änderungen am Canvas gehen nicht verloren (CRDT). Fügen zwei Personen gleichzeitig die
    letzte freie Notiz eines Feldes hinzu, darf das Feld kurz über der Grenze liegen; neue Notizen werden
    dann abgelehnt, bis wieder Platz ist.
11. Fristen abgeschlossener Schutzrechte (zurückgewiesen, zurückgenommen, erloschen) erscheinen nirgends
    mehr und lösen keine Erinnerung aus.
12. Wird das Datum einer Frist geändert, beginnen ihre Erinnerungen von vorn. Eine spät eingetragene
    Frist bekommt nur die dringendste erreichte Stufe, nicht alle verpassten.
13. Erinnerungsmails nennen Frist, Art und Team, aber nicht die Bezeichnung des Schutzrechts – sie
    kann eine noch geheime Erfindung verraten.
14. Das Kalender-Abo zeigt genau, was die Person im Kalender sieht; mit Deaktivierung der
    Mitgliedschaft, Widerruf oder neuem Link liefert es sofort nichts mehr.
15. Das Team-Opt-in bindet das Beratungsteam nur bei externen Modellen (ADR 0018): Ein Modell in der
    eigenen Infrastruktur darf für Admins und Berater:innen auch nicht freigegebene Bereiche nutzen
    (im KI-Audit-Log vermerkt); externe Modelle erhalten nur Freigegebenes, sonst wird kein Modell
    gefragt. Für Gründer:innen gilt ihre eigene Freigabe immer.
16. Jede Person bekommt ihren eigenen Wochenüberblick mit ihren eigenen Rechten – höchstens einmal je
    Woche; schlägt der Versand fehl, wird er beim nächsten Lauf nachgeholt.
17. Namen und Kontaktdaten gehen an externe Modelle nur als Platzhalter, solange die Organisation die
    Pseudonymisierung nicht abschaltet; lokale Modelle erhalten den Originaltext.
18. News-Quellen ruft nur der Server ab, nie der Browser (ADR 0019): nur `https:`, keine Adressen im
    internen Netz (Ausnahme: `NEWS_FETCH_PRIVATE_HOSTS`), jede Weiterleitung wird erneut geprüft.
    Gespeichert werden Titel, Link, Auszug (höchstens 500 Zeichen) und Zusammenfassung, nie der Volltext.
19. Die Frist einer Meldung schlägt eine Regel aus dem Text vor (Datum nach „Frist“, „bis zum“ …); das
    Beratungsteam bestätigt sie beim Kuratieren. Zusammenfassungen schreibt das Modell im Namen der
    Person, die die Quelle angelegt hat – nur solange sie Meldungen noch kuratieren darf.
20. Weiterleiten übernimmt eine Meldung; Teams sehen nur, was an sie weitergeleitet wurde. Wird eine
    Quelle gelöscht, bleiben übernommene Meldungen (und damit die Förderhinweise der Teams) erhalten.
21. Kontakte pflegt nur das Team selbst; das Beratungsteam liest sie (Reiter „Kontakte“ der Teamseite),
    andere Teams sehen nichts. Kontakte sind personenbezogene Daten Dritter (KI-Datenklasse `personal`)
    und gehen an kein Modell – es gibt keine Kontextquelle. Sie werden mit dem Team gelöscht.
22. Die Pipeline wird als Ganzes gespeichert: Wird eine Phase entfernt, verlassen ihre Kontakte die
    Pipeline (sie bleiben in der Liste, im Kanban unter „Nicht in der Pipeline“).
23. Finanzplanung und Kalkulationen bearbeitet nur das Team selbst; das Beratungsteam liest und
    exportiert, andere Teams sehen nichts. Eine Kalkulation, die eine Position nutzt, lässt sich nicht
    löschen.
24. Die Planung ist vereinfacht: Nettobeträge ohne Umsatzsteuer, Ertragsteuern und Abschreibungen;
    Zahlungen fallen in den geplanten Monat. Szenarien ändern nur Umsatz (und mengenabhängige Kosten),
    Kosten und den Start der Umsätze – Investitionen und Finanzierung bleiben gleich.
25. Positionen nach dem Ende eines verkürzten Planungszeitraums bleiben gespeichert, zählen aber nicht
    mit. Der Export enthält keine Formeln; Text aus Eingaben wird nie zu einer Formel.
26. Die Datenauskunft erstellen nur Admins; sie umfasst auch abgeschaltete Module. Interne Notizen zu
    den Teams der Person sind enthalten und vor der Herausgabe zu prüfen; Gespräche mit dem
    KI-Assistenten nur mit Anzahl und Zeitpunkten (Regel 7).
27. Das Datenpaket eines Teams enthält nur, was die herunterladende Person lesen darf – für
    Gründer:innen also nie die internen Notizen des Beratungsteams.
28. Nur archivierte Teams lassen sich löschen, nur von Admins und nur nach Eingabe des Teamnamens; alle
    Daten aller Module und die Dateien gehen mit.
29. Wer aus einer Organisation entfernt wird, verliert dort alle eigenen Daten; was die Person
    geschrieben hat, bleibt ohne Namen. Das Konto verschwindet, wenn keine Organisation bleibt –
    außer bei Betreiber:innen der Plattform (ADR 0023, 0024).
30. Betreiber:innen sehen von einer Organisation nur Name, Kennung und Anzahlen. Jede ihrer Aktionen
    steht im Protokoll der Organisation und im Plattformprotokoll; das Plattformprotokoll bleibt nach
    dem Löschen der Organisation erhalten.
31. Ein Zusatzmodul sehen Gründer:innen nur für Teams, für die es freigeschaltet ist; neue Teams
    starten mit der Basis. Das Beratungsteam sieht immer alles. Hat ein Team den KI-Assistenten
    nicht, gilt seine Datenfreigabe als nicht erteilt, bis er wieder freigeschaltet ist; Fristen-
    Erinnerungen ohne Schutzrechte-Modul gehen nur an die Beratung (ADR 0029).
32. Links zu Dateien speichern nur Titel und `https:`-Adresse; die Plattform ruft das Ziel nie ab, der
    Browser öffnet es erst beim Klick in einem neuen Tab. Rechte wie das Objekt: Team-Links pflegt die
    Beratung, Aufgaben-Links alle, die die Aufgabe bearbeiten dürfen (Gründer:innen entfernen nur
    eigene), Notiz-Links nur die Beratung. Links gehen mit ihrem Objekt.
33. Einträge des Spickzettels (Artikel vom Typ `faq`) sind immer nur für das Beratungsteam sichtbar –
    unabhängig davon, was Formular oder Import angeben; die Datenbank prüft das zusätzlich.
