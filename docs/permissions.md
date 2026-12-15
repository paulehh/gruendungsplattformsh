# Rollen und Rechte

> **Generiert** aus den Moduldefinitionen (`layers/*/module.ts`) mit `pnpm docs:permissions`.
> Nicht von Hand bearbeiten – Rechte ändert man im jeweiligen `module.ts`.

## Rollen

| Rolle          | Bedeutung                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Admin**      | Verwaltet die Organisation (Nutzer:innen, Erscheinungsbild, Module, KI-Einstellungen). Gehört in Session 1 zugleich zum Beratungsteam und sieht dessen Daten. |
| **Berater:in** | Projektmanager:in bzw. Gründungsberater:in. Sieht **alles innerhalb der eigenen Organisation**.                                                               |
| **Gründer:in** | Mitglied eines Gründungsteams. Sieht nur das **eigene Team** und für alle freigegebene Inhalte.                                                               |

Organisationen sehen einander nie: Jede fachliche Tabelle trägt `organization_id` und eine
Row-Level-Security-Policy; die Policy-Schicht prüft zusätzlich jede Aktion.

## Reichweiten

| Reichweite         | Bedeutung                                           |
| ------------------ | --------------------------------------------------- |
| ganze Organisation | alle Datensätze der eigenen Organisation            |
| eigenes Team       | nur Datensätze eines Teams, dem die Person angehört |
| nur eigene         | nur Datensätze, die der Person selbst gehören       |
| –                  | kein Zugriff                                        |

Unbekannte Aktionen und Team-Rechte ohne Angabe des Teams werden abgelehnt (fail closed).

## Matrix Rolle × Modul × Aktion

### Administration

Modul `admin`, immer aktiv.

| Aktion                    | Bedeutung                                                     | Admin              | Berater:in | Gründer:in |
| ------------------------- | ------------------------------------------------------------- | ------------------ | ---------- | ---------- |
| `admin.member.read`       | Mitglieder der Organisation mit Rolle und Status ansehen      | ganze Organisation | –          | –          |
| `admin.member.manage`     | Rollen ändern, Mitglieder deaktivieren und reaktivieren       | ganze Organisation | –          | –          |
| `admin.invitation.manage` | Personen einladen, Einladungen ansehen und widerrufen         | ganze Organisation | –          | –          |
| `admin.branding.manage`   | Logo, Primärfarbe, Impressum und Datenschutzerklärung pflegen | ganze Organisation | –          | –          |
| `admin.module.manage`     | Module für die Organisation ein- und ausschalten              | ganze Organisation | –          | –          |
| `admin.phase.manage`      | Betreuungsphasen anlegen, umbenennen, sortieren und entfernen | ganze Organisation | –          | –          |
| `admin.audit.read`        | Protokoll sicherheitsrelevanter Aktionen einsehen             | ganze Organisation | –          | –          |

### KI-Assistent

Modul `assistant`, je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams).

| Aktion                         | Bedeutung                                                                                                                                               | Admin              | Berater:in         | Gründer:in         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------------ |
| `assistant.chat.use`           | KI-Assistenten nutzen (eigene Unterhaltungen, dazu lesend die mit einem geteilten; Kontext nur im Rahmen der eigenen Rechte)                            | ganze Organisation | ganze Organisation | ganze Organisation |
| `assistant.conversation.share` | Eigene Unterhaltungen lesend teilen – mit dem eigenen bzw. betreuten Team oder dem Beratungsteam, nur wenn alle verwendeten Daten für sie sichtbar sind | ganze Organisation | ganze Organisation | ganze Organisation |
| `assistant.consent.read`       | Datenfreigabe eines Teams für den Assistenten einsehen                                                                                                  | ganze Organisation | ganze Organisation | eigenes Team       |
| `assistant.consent.manage`     | Datenfreigabe des eigenen Teams für den Assistenten festlegen (Opt-in)                                                                                  | –                  | –                  | eigenes Team       |
| `assistant.settings.manage`    | KI-Provider und Datenklassen-Matrix der Organisation festlegen                                                                                          | ganze Organisation | –                  | –                  |
| `assistant.audit.read`         | KI-Audit-Log einsehen                                                                                                                                   | ganze Organisation | –                  | –                  |
| `assistant.briefing.use`       | KI-Briefing zu einem Team erstellen (Stand und Gesprächsvorbereitung; nur vom Team freigegebene Daten)                                                  | ganze Organisation | ganze Organisation | –                  |

### Sicherungen

Modul `backup`, immer aktiv.

| Aktion            | Bedeutung                                               | Admin              | Berater:in | Gründer:in |
| ----------------- | ------------------------------------------------------- | ------------------ | ---------- | ---------- |
| `backup.run.read` | Stand und Verlauf der Sicherungen der Plattform ansehen | ganze Organisation | –          | –          |

### Business Model Canvas

Modul `canvas`, je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams).

| Aktion                   | Bedeutung                                                                                 | Admin              | Berater:in         | Gründer:in   |
| ------------------------ | ----------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------ |
| `canvas.board.read`      | Canvas eines Teams und seine Versionen ansehen                                            | ganze Organisation | ganze Organisation | eigenes Team |
| `canvas.board.edit`      | Canvas des eigenen Teams anlegen und bearbeiten, Versionen speichern und wiederherstellen | –                  | –                  | eigenes Team |
| `canvas.comment.read`    | Kommentare des Beratungsteams zum Canvas lesen                                            | ganze Organisation | ganze Organisation | eigenes Team |
| `canvas.comment.manage`  | Felder des Canvas kommentieren und Kommentare löschen                                     | ganze Organisation | ganze Organisation | –            |
| `canvas.comment.resolve` | Kommentare als erledigt markieren oder wieder öffnen                                      | ganze Organisation | ganze Organisation | eigenes Team |

### Basis (Teams, Aufgaben)

Modul `core`, immer aktiv.

| Aktion                   | Bedeutung                                                                                                                | Admin              | Berater:in         | Gründer:in         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------------------ | ------------------ |
| `core.account.manage`    | Eigenes Konto: Name, Passwort, Zwei-Faktor-Anmeldung, Organisation wechseln                                              | ganze Organisation | ganze Organisation | ganze Organisation |
| `core.team.read`         | Gründungsteams ansehen (Gründer:innen: nur das eigene Team)                                                              | ganze Organisation | ganze Organisation | eigenes Team       |
| `core.team.manage`       | Gründungsteams anlegen, bearbeiten, archivieren, Phasen zuordnen und Links zu Dateien des Teams pflegen                  | ganze Organisation | ganze Organisation | –                  |
| `core.teamModule.manage` | Zuschaltbare Module je Gründungsteam ein- und ausschalten (die Beratung sieht immer alle)                                | ganze Organisation | ganze Organisation | –                  |
| `core.team.delete`       | Archivierte Gründungsteams mit allen Daten und Dateien endgültig löschen                                                 | ganze Organisation | –                  | –                  |
| `core.task.read`         | Aufgaben ansehen (Gründer:innen: nur ans eigene Team adressierte)                                                        | ganze Organisation | ganze Organisation | eigenes Team       |
| `core.task.create`       | Aufgaben anlegen (Gründer:innen: nur für das eigene Team)                                                                | ganze Organisation | ganze Organisation | eigenes Team       |
| `core.task.update`       | Aufgaben bearbeiten und Links zu Dateien ergänzen (Gründer:innen: Status melden, Links ergänzen, eigene Aufgaben ändern) | ganze Organisation | ganze Organisation | eigenes Team       |
| `core.task.delete`       | Aufgaben löschen                                                                                                         | ganze Organisation | ganze Organisation | –                  |

### CRM Beratungsteam

Modul `crm`, immer aktiv.

| Aktion                    | Bedeutung                                                                                                   | Admin              | Berater:in         | Gründer:in   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------ |
| `crm.board.read`          | Teamübersicht als Tabelle und Kanban sowie Teamdetailseite öffnen                                           | ganze Organisation | ganze Organisation | –            |
| `crm.note.read`           | Interne Beratungsnotizen lesen (für Gründer:innen nie sichtbar)                                             | ganze Organisation | ganze Organisation | –            |
| `crm.note.manage`         | Interne Beratungsnotizen anlegen und löschen, Links zu Dateien anhängen                                     | ganze Organisation | ganze Organisation | –            |
| `crm.appointment.read`    | Termine ansehen (Gründer:innen: nur fürs eigene Team freigegebene)                                          | ganze Organisation | ganze Organisation | eigenes Team |
| `crm.appointment.manage`  | Termine und Fristen anlegen, ändern und löschen                                                             | ganze Organisation | ganze Organisation | –            |
| `crm.calendar.subscribe`  | Eigenen Kalender-Link (iCal) erstellen, erneuern und beenden; enthält nur, was die Person selbst sehen darf | ganze Organisation | ganze Organisation | nur eigene   |
| `crm.consultation.read`   | Gesprächsanfragen ansehen (Gründer:innen: nur die des eigenen Teams)                                        | ganze Organisation | ganze Organisation | eigenes Team |
| `crm.consultation.create` | Gesprächsanfrage stellen (Gründer:innen: nur fürs eigene Team)                                              | ganze Organisation | ganze Organisation | eigenes Team |
| `crm.digest.read`         | Wochenüberblick (Fortschritt, Stillstand, offene Anfragen) ansehen und per E-Mail erhalten                  | ganze Organisation | ganze Organisation | –            |
| `crm.consultation.manage` | Gesprächsanfragen bearbeiten (terminieren, erledigen, verwerfen)                                            | ganze Organisation | ganze Organisation | –            |

### Preismodell und Finanzplanung

Modul `finance`, je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams).

| Aktion                | Bedeutung                                                          | Admin              | Berater:in         | Gründer:in   |
| --------------------- | ------------------------------------------------------------------ | ------------------ | ------------------ | ------------ |
| `finance.plan.read`   | Preismodelle und Finanzplanung eines Teams ansehen und exportieren | ganze Organisation | ganze Organisation | eigenes Team |
| `finance.plan.manage` | Preismodelle und Finanzplanung des eigenen Teams bearbeiten        | –                  | –                  | eigenes Team |

### Schutzrechte

Modul `ip`, je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams).

| Aktion            | Bedeutung                                                                                            | Admin              | Berater:in         | Gründer:in   |
| ----------------- | ---------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------ |
| `ip.right.read`   | Schutzrechte eines Teams mit Fristen, Dokumenten und FTO-Notizen ansehen und Dokumente herunterladen | ganze Organisation | ganze Organisation | eigenes Team |
| `ip.right.manage` | Schutzrechte erfassen, ändern und löschen; Fristen, Dokumente und FTO-Notizen pflegen                | ganze Organisation | ganze Organisation | eigenes Team |

### Wissensdatenbank

Modul `knowledge`, je Organisation abschaltbar.

| Aktion                      | Bedeutung                                                                                         | Admin              | Berater:in         | Gründer:in         |
| --------------------------- | ------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------------ |
| `knowledge.article.read`    | Wissensdatenbank lesen (Gründer:innen: nur veröffentlichte Artikel für alle Zielgruppen)          | ganze Organisation | ganze Organisation | ganze Organisation |
| `knowledge.article.manage`  | Artikel anlegen, bearbeiten, veröffentlichen und löschen                                          | ganze Organisation | ganze Organisation | –                  |
| `knowledge.faq.read`        | Spickzettel des Beratungsteams lesen (Fragen und Antworten; pflegen mit knowledge.article.manage) | ganze Organisation | ganze Organisation | –                  |
| `knowledge.category.manage` | Kategorien der Wissensdatenbank verwalten                                                         | ganze Organisation | ganze Organisation | –                  |
| `knowledge.import.run`      | Artikel aus JSON/CSV importieren                                                                  | ganze Organisation | ganze Organisation | –                  |

### Kontakte (Mini-CRM der Teams)

Modul `leads`, je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams).

| Aktion                 | Bedeutung                                                    | Admin              | Berater:in         | Gründer:in   |
| ---------------------- | ------------------------------------------------------------ | ------------------ | ------------------ | ------------ |
| `leads.contact.read`   | Kontakte, Aktivitäten und Pipeline eines Teams ansehen       | ganze Organisation | ganze Organisation | eigenes Team |
| `leads.contact.manage` | Kontakte, Aktivitäten und Pipeline des eigenen Teams pflegen | –                  | –                  | eigenes Team |

### News und Förderprogramme

Modul `news`, je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams).

| Aktion               | Bedeutung                                                                                                       | Admin              | Berater:in         | Gründer:in   |
| -------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------ |
| `news.item.read`     | Neue und kuratierte Meldungen sowie Quellen ansehen                                                             | ganze Organisation | ganze Organisation | –            |
| `news.item.manage`   | Meldungen übernehmen, verwerfen, bearbeiten, zusammenfassen lassen, von Hand erfassen und an Teams weiterleiten | ganze Organisation | ganze Organisation | –            |
| `news.source.manage` | Quellen anlegen, ändern, löschen und den Abruf starten                                                          | ganze Organisation | ganze Organisation | –            |
| `news.share.read`    | Förderhinweise ansehen, die das Beratungsteam an ein Team weitergeleitet hat                                    | ganze Organisation | ganze Organisation | eigenes Team |

### Plattformbetrieb (Super-Admin)

Modul `platform`, kein Modul einer Organisation: Rollen in Organisationen haben hier keine Rechte. Zugang nur für Plattformbetreiber:innen (vergeben auf dem Server mit `pnpm platform:operator`) mit eingeschalteter Zwei-Faktor-Anmeldung (ADR 0024).

### Reifegrad (Readiness-Modell)

Modul `readiness`, je Organisation abschaltbar.

| Aktion                        | Bedeutung                                                                                                                                         | Admin              | Berater:in         | Gründer:in         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------------ |
| `readiness.model.read`        | Readiness-Modell (Dimensionen, Stufen, Kriterien) ansehen                                                                                         | ganze Organisation | ganze Organisation | ganze Organisation |
| `readiness.model.manage`      | Readiness-Modell der Organisation bearbeiten                                                                                                      | ganze Organisation | –                  | –                  |
| `readiness.status.read`       | Bewertungsrunden, Vergleich und Verlauf ansehen (Entwürfe der Gegenseite bleiben verborgen; Fremdbewertung für das Team erst nach eigener Abgabe) | ganze Organisation | ganze Organisation | eigenes Team       |
| `readiness.self.assess`       | Selbstbewertung des eigenen Teams bearbeiten und abgeben                                                                                          | –                  | –                  | eigenes Team       |
| `readiness.external.assess`   | Fremdbewertung bearbeiten und abgeben                                                                                                             | ganze Organisation | ganze Organisation | –                  |
| `readiness.round.manage`      | Bewertungsrunden vorzeitig abschließen                                                                                                            | ganze Organisation | ganze Organisation | –                  |
| `readiness.suggestion.read`   | Vorschläge fürs nächste Level ansehen (Gründer:innen: nur freigegebene)                                                                           | ganze Organisation | ganze Organisation | eigenes Team       |
| `readiness.suggestion.manage` | Vorschläge erzeugen, bearbeiten, freigeben, ablehnen und als Aufgaben zuweisen                                                                    | ganze Organisation | ganze Organisation | –                  |

### Datenexport und Auskunft

Modul `transfer`, immer aktiv.

| Aktion                        | Bedeutung                                                                                                                  | Admin              | Berater:in         | Gründer:in   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------ |
| `transfer.team_export.run`    | Datenpaket eines Gründungsteams herunterladen (Gründer:innen: nur das eigene Team; enthält nur, was die Person sehen darf) | ganze Organisation | ganze Organisation | eigenes Team |
| `transfer.subject_access.run` | Datenauskunft nach Art. 15 DSGVO für eine Person der Organisation erzeugen (alle Module, wird protokolliert)               | ganze Organisation | –                  | –            |
| `transfer.import.run`         | Daten importieren                                                                                                          | ganze Organisation | –                  | –            |

## Ergänzende Sichtbarkeitsregeln

Diese Regeln stehen im Code der Services und sind durch Integrationstests abgesichert:

- **Aufgaben:** Gründer:innen sehen nur Aufgaben mit Sichtbarkeit „Team“; interne Aufgaben des Beratungsteams existieren für sie nicht (404).
- **Reifegrad:** Entwürfe sieht nur die eigene Seite. Das Beratungsteam sieht die Selbstbewertung nach der Abgabe. Das Team sieht die Fremdbewertung erst, wenn es selbst abgegeben hat oder die Runde abgeschlossen ist.
- **Vorschläge:** Gründer:innen sehen nur freigegebene und als Aufgabe zugewiesene Vorschläge.
- **CRM:** Notizen sind intern. Termine sieht ein Team nur, wenn sie als „für das Team sichtbar“ markiert sind.
- **Wissensdatenbank:** Gründer:innen sehen nur veröffentlichte Artikel für alle; Entwürfe und Artikel „nur Beratungsteam“ bleiben verborgen – auch in Suche und KI-Kontext.
- **KI-Assistent:** Unterhaltungen sind privat. Auch Admins und Berater:innen können fremde Unterhaltungen nicht lesen; sichtbar ist nur die Zusammenfassung einer Gesprächsanfrage.
- **Module je Gründungsteam (M15, ADR 0029):** Ein Modul, das je Team freigeschaltet wird, sehen Gründer:innen nur für Teams, bei denen es freigeschaltet ist – ihre Teamrechte dieses Moduls gelten nur für diese Teams, ohne ein solches Team verschwindet das Modul. Das Beratungsteam sieht immer alles. Fristen-Erinnerungen gehen dann nur an die Beratung; die KI-Freigabe eines Teams ohne Assistent gilt als nicht erteilt.
- **Fremde Organisation → 404**, fremdes Team derselben Organisation → 403.

## KI-Datenklassen

Jedes Kontextstück, das an ein Modell gehen könnte, trägt eine Datenklasse. Vor jedem Aufruf wird
gefiltert: (1) Matrix der Organisation je Modell, (2) Opt-in des Teams je Bereich. Was nicht
durchkommt, wird nicht gesendet und im KI-Audit-Log als „zurückgehalten“ vermerkt.

### Voreinstellung der Matrix (je Organisation unter „KI-Einstellungen“ änderbar)

| Datenklasse                                         | Modell in eigener Infrastruktur (Demo-Modell, lokales Modell) | Externer Dienst (Mistral API, Claude API) |
| --------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------- |
| Wissensdatenbank (`knowledge`)                      | ja                                                            | ja                                        |
| Teaminterna (Reifegrad, Aufgaben) (`team_internal`) | ja                                                            | nein                                      |
| Personenbezogene Daten (`personal`)                 | ja                                                            | nein                                      |
| Finanzdaten (`financial`)                           | ja                                                            | nein                                      |
| Schutzrechte und Vertrauliches (`ip_confidential`)  | ja                                                            | nein                                      |

### Opt-in je Gründungsteam

Teamdaten werden nur verwendet, wenn das Team den Bereich selbst freigegeben hat (Voreinstellung: nein).
Die Freigabe ändern können nur Mitglieder des Teams (`assistant.consent.manage`).

| Bereich                                                      | Datenklasse                                                       | Voreinstellung |
| ------------------------------------------------------------ | ----------------------------------------------------------------- | -------------- |
| Reifegrad-Bewertungen (`readiness`)                          | Teaminterna                                                       | nein           |
| Aufgaben und Meilensteine (`tasks`)                          | Teaminterna                                                       | nein           |
| Schutzrechte (`ip`)                                          | Schutzrechte und Vertrauliches                                    | nein           |
| Beratungsgespräche (Notizen, Anfragen, Termine) (`advisory`) | Personenbezogene Daten (Notizen, Anfragen), Teaminterna (Termine) | nein           |

Die eigene Nachricht im Chat geht immer an das gewählte Modell. Bei externen Diensten weist die
Oberfläche darauf hin, keine vertraulichen Informationen einzugeben.
