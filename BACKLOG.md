# BACKLOG

Lebendes Dokument: am Ende jeder Session Status aktualisieren, Neues ergänzen.

**Priorität:** Now (nächste 1–2 Sessions) · Next (danach) · Later (bewusst zurückgestellt)
**Status:** ✅ erledigt · 🔶 teilweise · ⬜ offen
**Größe:** S (< ½ Session) · M (~ ½ Session) · L (ganze Session oder mehr)

## Reihenfolge der nächsten Sessions (Vorschlag)

| Session | Ziel                                                                                                   | Wichtigste Stories          |
| ------- | ------------------------------------------------------------------------------------------------------ | --------------------------- |
| 2       | ✅ **Business Model Canvas** – erst Versionen, dann Echtzeit                                           | F1–F4, dazu Schulden T1, T2 |
| 3       | ✅ **Schutzrechte** mit Fristen im Kalender                                                            | E1–E4, B6 (iCal), T3        |
| 4       | ✅ **KI-Ausbau:** semantische Suche, Streaming, Briefing, Digest, Pseudonymisierung                    | H6–H8, H10, D5, T5          |
| 5       | ✅ **News zu Förderprogrammen**, **Mini-CRM der Teams**, Betreuungsphasen                              | H9, C1–C3, B8, O4           |
| 6       | ✅ **Preismodell und Finanzplanung**                                                                   | G1–G4                       |
| 7       | ✅ **Datenexport, DSGVO-Auskunft, Löschkonzept, Sicherungen** (Import offen)                           | J1, J3, J4, K2, K3, M3, T14 |
| 8       | ✅ **Userverwaltung:** Passwort-Reset, 2FA, Org-Wechsel, Super-Admin (SSO offen)                       | I4, I5, I7–I9, T9           |
| 9       | **Erstes Feedback:** Darstellung, Erstanfrage, Duzen, Spickzettel, Dateilinks, geteilte Unterhaltungen | M12, B12, M13, D9, N1, H18  |
| 10      | **SSO** (OIDC, Hochschul-IdP über Broker) und **Härtung:** BITV-Prüfung, Monitoring                    | I6, I10, M1, M2, M4–M7, L4  |

Weiterhin offen: O1 (Modell-Lizenz) – vor dem produktiven Einsatz klären –, O14 (Umfang der
Pseudonymisierung) und neu O15 (fachliche Prüfung der Finanzplanung). Entschieden: O3 (ADR 0015),
O4 (ADR 0018) und O13 (bleibt wie gebaut). Aus Session 5 verschoben: B5 (Personen und Hochschulen)
und B7 (gespeicherte Tabellenansichten); aus Session 6 neu: G5–G8. Aus Session 7 offen: J2 (Import),
der Organisations-Export (zweiter Teil von K3) und O9 (Fristen des Löschkonzepts bestätigen). Aus
Session 8 verschoben: I6 (SSO); neu I10 (2FA-Pflicht je Organisation) und I11 (Organisation sperren).

Erstes Feedback (Dezember 2026): MS Forms wird durch eine eigene Erstanfrage ersetzt (B12), die
Plattform duzt (M13), Spickzettel (D9), Links zu Dateien (N1), geteilte Unterhaltungen (H18) und
Darstellungsfehler (M12) kommen in Session 9; Kontakte der Beratung mit Weitergabe (B5, B13) danach.
Dafür offen: O17, O19–O21; O18 ist entschieden (überall duzen, ADR 0025).

---

## A · Reifegrad / Innovation Readiness Level (Fokus)

| ID  | Story                                                                                                 | Akzeptanzkriterien                                                                                                                                                | Prio  | Status | Größe |
| --- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| A1  | Als Admin passe ich das Reifegrad-Modell meiner Organisation an.                                      | 6 Dimensionen × 9 Stufen als Vorgabe; Namen, Beschreibungen, Kriterien editierbar; jede Organisation hat ihr eigenes Modell                                       | Now   | ✅     | M     |
| A2  | Als Gründer:in bewerte ich mein Vorhaben geführt selbst.                                              | Wizard mit einem Schritt je Dimension; Stufe und Begründung Pflicht, Belege optional; Zwischenspeichern; nach Abgabe unveränderlich                               | Now   | ✅     | L     |
| A3  | Als Berater:in bewerte ich ein Team und sehe dessen Selbstbewertung daneben.                          | Selbstbewertung erst nach Abgabe sichtbar; eigene Stufe und Begründung je Dimension                                                                               | Now   | ✅     | M     |
| A4  | Als Team und Beratung sehen wir den Vergleich.                                                        | Radar-Chart Selbst/Fremd; Abweichungen ab 2 Stufen hervorgehoben; Begründungen beider Seiten; Tabellenansicht; Team sieht Fremdbewertung erst nach eigener Abgabe | Now   | ✅     | L     |
| A5  | Als Team und Beratung sehen wir den Verlauf über mehrere Runden.                                      | Diagramm je Dimension; Rundenliste; neue Runde nach Abschluss startbar                                                                                            | Now   | ✅     | M     |
| A6  | Als Berater:in erhalte ich Vorschläge fürs nächste Level.                                             | Regelbasiert aus den Kriterien der nächsten Stufe; KI-Empfehlungen nur mit Quelle aus der Wissensdatenbank; keine Dubletten                                       | Now   | ✅     | L     |
| A7  | Als Berater:in bearbeite ich Vorschläge, gebe sie frei und weise sie als Aufgabe oder Meilenstein zu. | Team sieht nur Freigegebenes; Aufgabe erscheint beim Team mit Herkunft                                                                                            | Now   | ✅     | M     |
| A8  | Als Admin ändere ich die Struktur des Modells (Dimension hinzufügen/entfernen).                       | Neue Modellversion; alte Runden bleiben mit ihrer Version lesbar                                                                                                  | Next  | ⬜     | L     |
| A9  | Als Berater:in ergänze ich eigene Vorschläge von Hand.                                                | Quelle „Vom Beratungsteam“; gleiche Freigabe-Logik                                                                                                                | Next  | ⬜     | S     |
| A10 | Als Gründer:in hake ich beim Bewerten die Kriterien einzeln ab.                                       | Checkliste je Stufe; Vorschlag der Stufe aus erfüllten Kriterien                                                                                                  | Next  | ⬜     | M     |
| A11 | Als Gründer:in lade ich Belege als Datei hoch.                                                        | Datei je Dimension; Zugriff nur Team und Beratung; im Dateispeicher mit Org-Präfix                                                                                | Next  | ⬜     | M     |
| A12 | Als Berater:in exportiere ich den Vergleich als PDF für das Beratungsgespräch.                        | Barrierearmes PDF mit Profil, Tabelle, Begründungen                                                                                                               | Later | ⬜     | M     |
| A13 | Als Berater:in werde ich erinnert, wenn eine Fremdbewertung länger aussteht.                          | Hinweis auf der Startseite ✅; E-Mail-Erinnerung per Hintergrundjob                                                                                               | Later | 🔶     | S     |
| A14 | Als Berater:in vergleiche ich zwei Runden direkt miteinander.                                         | Auswahl zweier Runden; Veränderung je Dimension                                                                                                                   | Later | ⬜     | M     |

## B · CRM Beratungsteam

| ID  | Story                                                                    | Akzeptanzkriterien                                                                                                                             | Prio  | Status | Größe |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| B1  | Als Berater:in sehe ich alle Teams als Tabelle.                          | Serverseitig sortier-, filter-, paginierbar; Spalten ein-/ausblendbar                                                                          | Now   | ✅     | M     |
| B2  | Als Berater:in sehe ich die Teams als Kanban nach Betreuungsphase.       | Drag & Drop; Alternative ohne Ziehen (Auswahl, Tastatur); Ansage der Änderung                                                                  | Now   | ✅     | M     |
| B3  | Als Berater:in sehe ich auf der Teamseite alles zu einem Team.           | Reiter Übersicht, Reifegrad, Notizen, Termine, Aufgaben; Module ergänzen eigene Reiter                                                         | Now   | ✅     | M     |
| B4  | Als Berater:in pflege ich Termine und sehe sie im Kalender.              | Monatsansicht und Liste; Team sieht nur freigegebene Termine                                                                                   | Now   | ✅     | M     |
| B5  | Als Berater:in verwalte ich Personen und Hochschulen.                    | Eigene Listen; Personen ohne Konto; Zuordnung zu Teams                                                                                         | Next  | ⬜     | M     |
| B6  | Als Berater:in abonniere ich Termine und Fristen per iCal.               | Feed-URL mit Token; nur eigene Organisation                                                                                                    | Now   | ✅     | S     |
| B7  | Als Berater:in speichere ich Tabellenansichten (Filter, Spalten).        | Je Person gespeichert; Standardansicht wählbar                                                                                                 | Next  | ⬜     | S     |
| B8  | Als Admin konfiguriere ich die Betreuungsphasen.                         | Anlegen, umbenennen, sortieren; Teams behalten ihre Phase                                                                                      | Next  | ✅     | S     |
| B9  | Als Berater:in plane ich aus einer Gesprächsanfrage direkt einen Termin. | Termin mit Bezug zur Anfrage; Status „terminiert“                                                                                              | Next  | ⬜     | S     |
| B10 | Als Berater:in sehe ich Wochen- und Tagesansicht im Kalender.            | Umschaltbar; Tastaturbedienung                                                                                                                 | Later | ⬜     | M     |
| B11 | Als Berater:in ordne ich Gründer:innen nachträglich einem Team zu.       | Teamseite: hinzufügen, Rolle ändern, herausnehmen; nur aktive Gründer:innen; Protokoll                                                         | Next  | ✅     | S     |
| B12 | Als Interessent:in stelle ich ohne Konto eine Erstanfrage.               | Öffentliches Formular in Schritten (ersetzt MS Forms); landet in `/anfragen`; Rate-Limit, Honeypot, Einwilligung, Löschfrist; Fragen siehe O17 | Now   | ⬜     | M     |
| B13 | Als Berater:in gebe ich einen Kontakt an ein Gründungsteam weiter.       | Kopie in den Kontakten des Teams (`leads`); Protokoll; setzt B5 voraus; Chat siehe O20                                                         | Next  | ⬜     | M     |
| B14 | Als Berater:in gleiche ich Kontakte mit einem Adressbuch ab.             | CardDAV (z. B. Nextcloud Contacts), Open Source zuerst; über den abgesicherten Abrufer                                                         | Later | ⬜     | L     |

## C · Mini-CRM der Gründungsteams (Layer `leads`, aktiv seit Session 5)

| ID  | Story                                                                                | Akzeptanzkriterien                                                                                          | Prio  | Status | Größe |
| --- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| C1  | Als Gründer:in lege ich Kontakte (Kund:innen, Partner, Investor:innen) an.           | Felder laut Entwurf; nur eigenes Team; Datenklasse „personenbezogen“                                        | Next  | ✅     | M     |
| C2  | Als Gründer:in führe ich eine eigene Pipeline.                                       | Phasen je Team; Liste und Kanban (Komponente aus dem CRM wiederverwenden)                                   | Next  | ✅     | M     |
| C3  | Als Berater:in sehe ich die Kontakte eines Teams (nur lesend).                       | Reiter auf der Teamseite                                                                                    | Next  | ✅     | S     |
| C4  | Als Gründer:in sehe ich fällige nächste Schritte im Kalender und auf der Startseite. | Kalenderquelle (`registerCalendarSource`), Widget; nur eigenes Team                                         | Next  | ⬜     | S     |
| C5  | Als Gründer:in werde ich an veraltete Kontakte erinnert (DSGVO).                     | Hinweis auf Kontakte ohne Aktivität seit 12 Monaten; Löschen in einem Schritt; Export für Auskunft (mit K1) | Next  | ⬜     | S     |
| C6  | Als Berater:in sehe ich im Reifegrad, wie viele Gespräche ein Team geführt hat.      | Hinweis bei „Kund:innen und Markt“ über `registerDimensionHintSource`                                       | Later | ⬜     | S     |

## D · Wissensdatenbank

| ID  | Story                                                                          | Akzeptanzkriterien                                                                                               | Prio  | Status | Größe |
| --- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| D1  | Als Berater:in lege ich Artikel, Vorlagen, Checklisten und Links an.           | Markdown; Kategorie, Schlagwörter, Status, Sichtbarkeit                                                          | Now   | ✅     | M     |
| D2  | Als Nutzer:in durchsuche ich die Wissensdatenbank.                             | Deutsche Volltextsuche mit Treffer-Auszug; Filter; Gründer:innen sehen nur Veröffentlichtes                      | Now   | ✅     | M     |
| D3  | Als Berater:in verknüpfe ich Artikel mit Reifegrad-Stufen.                     | Dimension und Stufenbereich; Grundlage der KI-Vorschläge                                                         | Now   | ✅     | S     |
| D4  | Als Berater:in importiere ich Inhalte per JSON/CSV.                            | Vorschau mit Fehlerbericht; Aktualisierung über externe ID                                                       | Now   | 🔶     | M     |
| D5  | Als Nutzer:in finde ich Inhalte auch bei anderer Wortwahl (semantische Suche). | Embeddings in pgvector; Hybrid aus Volltext und Vektor; Modell austauschbar                                      | Next  | ✅     | L     |
| D6  | Als Berater:in importiere ich den Export der bestehenden Gründerplattform.     | Echtes Exportformat abbilden (noch unbekannt, siehe O5); Anhänge                                                 | Next  | ⬜     | M     |
| D7  | Als Berater:in hänge ich Dateien an Artikel an.                                | Upload in den Dateispeicher; Virenprüfung klären                                                                 | Later | ⬜     | M     |
| D8  | Als Berater:in sehe ich frühere Fassungen eines Artikels.                      | Versionen mit Wiederherstellen                                                                                   | Later | ⬜     | M     |
| D9  | Als Berater:in nutze ich einen Spickzettel (FAQ) des Beratungsteams.           | Kompaktes Format Frage/Antwort; nur Beratung; eigene Ansicht in der Wissensdatenbank; vom Assistenten auffindbar | Now   | ⬜     | S     |

## E · Gewerbliche Schutzrechte (Layer `ip`)

| ID  | Story                                                                        | Akzeptanzkriterien                                         | Prio  | Status | Größe |
| --- | ---------------------------------------------------------------------------- | ---------------------------------------------------------- | ----- | ------ | ----- |
| E1  | Als Team erfasse ich Patente, Gebrauchsmuster, Marken und Designs.           | Art, Status, Anmelder:in, Aktenzeichen, Daten, Kosten      | Now   | ✅     | M     |
| E2  | Als Team sehe ich Fristen und werde erinnert.                                | Fristen im Kalender; Erinnerung per E-Mail                 | Now   | ✅     | M     |
| E3  | Als Team lege ich Dokumente und FTO-Notizen ab.                              | Datenklasse „vertraulich“; nie an externe KI ohne Freigabe | Now   | ✅     | M     |
| E4  | Als Berater:in sehe ich den Schutzrechtsstand neben der Reifegrad-Dimension. | Reiter auf der Teamseite; Hinweis im Vergleich             | Now   | ✅     | S     |
| E5  | Als Team plane ich Jahres- und Verlängerungsgebühren.                        | Gebühren je Jahr aus Art und Amt; Summe über die Laufzeit  | Next  | ⬜     | M     |
| E6  | Als Person wähle ich, welche Erinnerungen ich per E-Mail bekomme.            | Einstellung je Person und Modul; Abmeldung in jeder Mail   | Next  | ⬜     | S     |
| E7  | Als Team beschränke ich FTO-Notizen auf einzelne Mitglieder.                 | Rollen im Team; Beratung sieht weiter alles                | Later | ⬜     | M     |
| E8  | Als Berater:in exportiere ich die Fristen aller Teams.                       | CSV/XLSX mit Team, Schutzrecht, Frist, Status              | Later | ⬜     | S     |

## F · Business Model Canvas (Layer `canvas`)

| ID  | Story                                                        | Akzeptanzkriterien                                                                 | Prio  | Status | Größe |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----- | ------ | ----- |
| F1  | Als Team fülle ich ein Business Model Canvas aus.            | Neun Felder mit Notizzetteln; per Tastatur bedienbar                               | Now   | ✅     | M     |
| F2  | Als Team speichere ich Versionen und stelle sie wieder her.  | Benannte Schnappschüsse; Vergleich zweier Versionen                                | Now   | ✅     | M     |
| F3  | Als Team arbeiten wir gleichzeitig am Canvas.                | Yjs über eigenen WebSocket; Rechteprüfung beim Verbinden; Persistenz in PostgreSQL | Now   | ✅     | L     |
| F4  | Als Berater:in kommentiere ich einzelne Felder.              | Kommentare je Feld; erledigt markieren                                             | Now   | ✅     | S     |
| F5  | Als Team nutze ich Lean Canvas und Value Proposition Canvas. | Vorlagen über dieselbe Komponente                                                  | Later | ⬜     | M     |
| F6  | Als Team lasse ich den Assistenten mein Canvas einbeziehen.  | Kontextquelle mit Datenklasse `team_internal`; eigener Opt-in-Bereich „Canvas“     | Next  | ⬜     | S     |
| F7  | Als Team erfahre ich von neuen Kommentaren.                  | Hinweis auf der Startseite und im Team-Reiter; optional E-Mail                     | Next  | ⬜     | S     |
| F8  | Als Team drucke oder exportiere ich das Canvas.              | Druckansicht im klassischen Raster; PDF ohne externe Dienste                       | Later | ⬜     | S     |

## G · Preismodell und Finanzplanung (Layer `finance`, aktiv seit Session 6)

| ID  | Story                                                               | Akzeptanzkriterien                                                                                                                                           | Prio  | Status | Größe |
| --- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ------ | ----- |
| G1  | Als Team kalkuliere ich Preise.                                     | Kosten, Marge, Preis je Einheit; Annahmen dokumentiert                                                                                                       | Now   | ✅     | M     |
| G2  | Als Team plane ich Umsatz, Kosten und Liquidität über 3–5 Jahre.    | Monatswerte; Summen je Jahr; Beträge in Cent                                                                                                                 | Now   | ✅     | L     |
| G3  | Als Team vergleiche ich Szenarien.                                  | Basis, vorsichtig, optimistisch; Diagramm mit Tabellenansicht                                                                                                | Now   | ✅     | M     |
| G4  | Als Team exportiere ich die Planung.                                | XLSX und CSV                                                                                                                                                 | Now   | ✅     | S     |
| G5  | Als Team plane ich Steuern, Zahlungsziele und Darlehen.             | Umsatzsteuer-Zahllast, Zahlungsziele in Monaten, Abschreibungen, Darlehen mit Tilgungsplan; Hinweis auf vereinfachte Planung entfällt nur, was abgedeckt ist | Next  | ⬜     | L     |
| G6  | Als Team lasse ich den Assistenten meine Finanzplanung einbeziehen. | Kontextquelle mit Datenklasse `financial`; eigener Freigabebereich „Finanzen“ in `CONSENT_AREAS`; Kennzahlen statt Rohwerte                                  | Next  | ⬜     | S     |
| G7  | Als Berater:in sehe ich die Finanzlage aller Teams im Überblick.    | Tabelle mit Kapitalbedarf, Finanzierungslücke und Gewinnschwelle je Team; Sortierung; nur Teams, die ich sehen darf                                          | Later | ⬜     | M     |
| G8  | Als Team kopiere und sortiere ich Kalkulationen.                    | Kalkulation duplizieren; Reihenfolge per Schaltflächen                                                                                                       | Later | ⬜     | S     |

## H · KI-Assistent

| ID  | Story                                                                                          | Akzeptanzkriterien                                                                                                                                                                                                                           | Prio  | Status | Größe |
| --- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| H1  | Als Organisation wähle ich das Modell und was es sehen darf.                                   | Provider aus der Serverkonfiguration; Datenklassen-Matrix je Modell                                                                                                                                                                          | Now   | ✅     | M     |
| H2  | Als Team entscheide ich, welche unserer Bereiche der Assistent nutzt.                          | Opt-in je Bereich; ohne Freigabe nur Wissensdatenbank                                                                                                                                                                                        | Now   | ✅     | S     |
| H3  | Als Nutzer:in frage ich den Assistenten und sehe die Quellen.                                  | Abruf aus der Wissensdatenbank; Quellenlinks; Kontext nur im Rahmen meiner Rechte                                                                                                                                                            | Now   | ✅     | L     |
| H4  | Als Admin sehe ich im Audit-Log jede KI-Anfrage.                                               | Person, Modell, Datenklassen, zurückgehaltene Klassen, Datensätze, Token, Zeit; keine Inhalte                                                                                                                                                | Now   | ✅     | M     |
| H5  | Als Team werde ich an Menschen übergeben, wenn der Assistent an Grenzen kommt.                 | Regeln für Recht/Steuern, Schutzrechtsstrategie, Finanzierung, Belastung, Unzufriedenheit, fehlende Quellen; Gesprächsanfrage im CRM; offen kommuniziert                                                                                     | Now   | ✅     | M     |
| H6  | Als Nutzer:in sehe ich die Antwort, während sie entsteht (Streaming).                          | Server-Sent Events; Abbruch möglich                                                                                                                                                                                                          | Next  | ✅     | M     |
| H7  | Als Berater:in erhalte ich eine Zusammenfassung zu einem Team und eine Gesprächsvorbereitung.  | Aus Reifegrad, Aufgaben, Notizen – je nach Freigabe                                                                                                                                                                                          | Next  | ✅     | M     |
| H8  | Als Beratungsteam erhalten wir einen wöchentlichen Digest.                                     | Hintergrundjob (pg-boss); Fortschritt, Stillstand, offene Anfragen                                                                                                                                                                           | Next  | ✅     | M     |
| H9  | Als Berater:in erhalte ich News zu Förderprogrammen (Layer `news`).                            | Quellen (RSS/Web); Zusammenfassung mit Link; kuratieren und an Teams weiterleiten                                                                                                                                                            | Now   | ✅     | L     |
| H10 | Als Organisation lasse ich Personendaten vor externen Aufrufen pseudonymisieren.               | Namen und Kontaktdaten ersetzt; Rückabbildung nur lokal                                                                                                                                                                                      | Next  | ✅     | M     |
| H11 | Als Berater:in sehe ich die Abweichungsanalyse Selbst/Fremd als Text.                          | KI-Zusammenfassung mit Bezug auf Begründungen                                                                                                                                                                                                | Later | ⬜     | S     |
| H12 | Als Admin sehe ich Kosten und Nutzung je Modell.                                               | Auswertung des Audit-Logs                                                                                                                                                                                                                    | Later | ⬜     | S     |
| H13 | Als Organisation lasse ich auch Namen ohne Konto pseudonymisieren.                             | Lokales Erkennungsmodell (NER) für Personen-, Firmen- und Ortsnamen; nur zusätzlich zur Liste der Mitglieder (ADR 0017)                                                                                                                      | Later | ⬜     | M     |
| H14 | Als Berater:in wähle ich, für welche Teams ich den Wochenüberblick bekomme.                    | Filter „nur meine Teams“ bzw. Zuständigkeit; abhängig von O13                                                                                                                                                                                | Later | ⬜     | S     |
| H15 | Als Gründer:in erhalte ich eine E-Mail, wenn die Beratung mir ein Förderprogramm weiterleitet. | Nur Titel-freier Hinweis mit Link; abbestellbar (mit E6)                                                                                                                                                                                     | Next  | ⬜     | S     |
| H16 | Als Gründer:in frage ich den Assistenten nach den Programmen, die uns empfohlen wurden.        | Suchquelle `news` (`registerAiSearchSource`, Datenklasse `knowledge`): Beratung findet alle übernommenen, Teams nur die weitergeleiteten Meldungen mit laufender Frist; Quelle verlinkt. Offen: Hinweis des Beratungsteams (`team_internal`) | Next  | ✅     | S     |
| H17 | Als Berater:in bekomme ich beim Weiterleiten passende Teams vorgeschlagen.                     | Nach Phase, Reifegrad und Stichworten; Vorschlag, keine Automatik                                                                                                                                                                            | Later | ⬜     | M     |
| H18 | Als Team bzw. Beratung teile ich eine Unterhaltung mit dem Assistenten.                        | Freigabe für das eigene Team oder das Beratungsteam, nur lesend; nur im Kreis, der die verwendeten Daten ohnehin sehen darf; widerrufbar                                                                                                     | Now   | ⬜     | M     |

## I · Userverwaltung

| ID  | Story                                                                       | Akzeptanzkriterien                                                             | Prio  | Status | Größe |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----- | ------ | ----- |
| I1  | Als Admin lade ich Personen ein.                                            | E-Mail mit Link; Rolle und optional Team; einmalig gültig, 7 Tage              | Now   | ✅     | M     |
| I2  | Als Admin ändere ich Rollen und deaktiviere Zugänge.                        | Schutz des letzten Admins und vor Selbständerung; Protokoll                    | Now   | ✅     | S     |
| I3  | Als Nutzer:in melde ich mich mit E-Mail und Passwort an.                    | Rate-Limit; Sitzungen                                                          | Now   | ✅     | S     |
| I4  | Als Nutzer:in setze ich mein Passwort zurück.                               | Link per E-Mail, 1 h gültig; alle Sitzungen enden; „Mein Konto“                | Next  | ✅     | S     |
| I5  | Als Nutzer:in sichere ich mein Konto mit 2FA.                               | TOTP über Better Auth; Backup-Codes; Gerät 30 Tage vertrauen                   | Next  | ✅     | M     |
| I6  | Als Hochschule melde ich mich per SSO an.                                   | OIDC und SAML; Shibboleth/DFN-AAI prüfen (nach Session 9 verschoben)           | Now   | ⬜     | L     |
| I7  | Als Nutzer:in mehrerer Organisationen wechsle ich die Organisation.         | Auswahl in der Kopfzeile und unter „Mein Konto“                                | Next  | ✅     | S     |
| I8  | Als Betreiber verwalte ich Organisationen als Super-Admin.                  | Eigene Rolle über allen Organisationen; jeder Zugriff protokolliert (ADR 0024) | Next  | ✅     | L     |
| I9  | Als Admin entferne ich Mitglieder vollständig und sende Einladungen erneut. | Löschen mit Anonymisierung der Historie (ADR 0023)                             | Next  | ✅     | S     |
| I10 | Als Admin verlange ich die Zwei-Faktor-Anmeldung für Admins und Beratung.   | Einstellung je Organisation; Hinweis und Sperre bis zur Einrichtung            | Next  | ⬜     | S     |
| I11 | Als Betreiber sperre ich eine Organisation vorübergehend.                   | Anmeldung in die Organisation gesperrt, Daten bleiben                          | Later | ⬜     | S     |

## J · Import/Export (Layer `transfer`)

| ID  | Story                                                                    | Akzeptanzkriterien                                | Prio | Status | Größe |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------- | ---- | ------ | ----- |
| J1  | Als Berater:in exportiere ich CRM-Daten als CSV/XLSX/JSON.               | Je Liste; Hintergrundjob bei großen Mengen        | Now  | ✅     | M     |
| J2  | Als Admin importiere ich CRM-Daten.                                      | Vorschau, Fehlerbericht, Dublettenprüfung         | Next | ⬜     | M     |
| J3  | Als Admin erzeuge ich die Datenauskunft für eine Person (DSGVO Art. 15). | Alle Daten der Person aus allen Modulen als Paket | Now  | ✅     | L     |
| J4  | Als Team exportiere ich alle Daten unseres Vorhabens.                    | Ein Paket je Team                                 | Now  | ✅     | M     |

Zu J1: Teamtabelle, Termine des Kalendermonats und Gesprächsanfragen – je mit den Filtern der Seite.
Statt eines Hintergrundjobs gilt eine Obergrenze von 10.000 Zeilen; eine solche Datei entsteht in unter
100 ms (ADR 0021). Zu J3/J4: Registry `registerExportSource`, Vollständigkeitstest über alle Spalten
mit Personenbezug, Paket als ZIP mit XLSX, JSON und CSV. J2 (Import) ist auf eine spätere Session
verschoben; das Exportformat der bestehenden Plattform (O5) fehlt weiter.

## K · Backup (Layer `backup`)

| ID  | Story                                                                                   | Akzeptanzkriterien                                         | Prio | Status | Größe |
| --- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---- | ------ | ----- |
| K1  | Als Betreiber sichere ich Datenbank und Dateien per Kommando und stelle sie wieder her. | `pnpm backup` / `pnpm restore`; Wiederherstellung getestet | Now  | ✅     | S     |
| K2  | Als Betreiber laufen Sicherungen automatisch.                                           | Zeitplan als Hintergrundjob; Aufbewahrung; Verschlüsselung | Now  | ✅     | M     |
| K3  | Als Admin sehe ich Sicherungen und exportiere meine Organisation.                       | Übersicht mit Status; Organisations-Export                 | Now  | 🔶     | M     |

Zu K2: Der Zeitplan ist bewusst kein Job der Anwendung, sondern ein systemd-Timer bzw. cron-Job des
Betriebs (ADR 0022, `docs/betrieb.md`) – `pg_dump` braucht eine Rolle, die RLS umgeht. Verschlüsselung
mit gpg, Aufbewahrung `BACKUP_KEEP_DAYS`, jeder Lauf in `backup_run`. Zu K3: Übersicht mit Stand
(aktuell, veraltet, fehlgeschlagen) und Verlauf ist fertig; der Export der ganzen Organisation fehlt.

## L · Erscheinungsbild

| ID  | Story                                                    | Akzeptanzkriterien                                                   | Prio  | Status | Größe |
| --- | -------------------------------------------------------- | -------------------------------------------------------------------- | ----- | ------ | ----- |
| L1  | Als Admin setze ich Logo und Primärfarbe.                | Wirkt sofort; Kontrastprüfung; Logo nur PNG/JPEG/WebP                | Now   | ✅     | M     |
| L2  | Als Admin pflege ich Impressum und Datenschutzerklärung. | Markdown; öffentlich erreichbar                                      | Now   | 🔶     | S     |
| L3  | Als Organisation nutze ich eine eigene Domain.           | Organisation aus der Domain; Login-Seite im eigenen Erscheinungsbild | Later | ⬜     | M     |
| L4  | Als Nutzer:in verwende ich den Dunkelmodus.              | KERN-Dunkelthema; Kontrastprüfung der Primärfarbe für beide Modi     | Later | ⬜     | M     |

Zu L2: Abgemeldete Besucher:innen sehen den Plattform-Hinweis statt des Organisationstexts, weil die
Organisation ohne Anmeldung noch nicht bestimmbar ist (hängt an L3).

## M · Querschnitt: Sicherheit, Barrierefreiheit, Betrieb

| ID  | Story                                                    | Akzeptanzkriterien                                                                              | Prio  | Status | Größe |
| --- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| M1  | Externe BITV/WCAG-Prüfung mit Screenreader-Tests.        | Manuelle Prüfung der Kernabläufe (NVDA, VoiceOver); Befunde im Backlog                          | Next  | ⬜     | M     |
| M2  | Rate-Limits und Sitzungsdaten für mehrere App-Instanzen. | Zähler in PostgreSQL statt im Speicher                                                          | Later | ⬜     | S     |
| M3  | Löschkonzept und Aufbewahrungsfristen.                   | Je Tabelle Frist und Löschweg dokumentiert und umgesetzt                                        | Now   | ✅     | M     |
| M4  | Monitoring und Fehlerberichte ohne Drittanbieter.        | Metrik-Endpunkt; Log-Auswertung selbst gehostet                                                 | Later | ⬜     | M     |
| M5  | CI-Pipeline.                                             | `pnpm check`, Integrations- und E2E-Tests bei jedem Push                                        | Next  | ⬜     | S     |
| M6  | Team-Ebene zusätzlich in der Datenbank absichern.        | RLS-Policies je Team als dritte Verteidigungslinie                                              | Later | ⬜     | L     |
| M7  | Englische Oberfläche.                                    | Zweite Sprachdatei je Layer; Sprachwahl                                                         | Later | ⬜     | M     |
| M8  | Echtzeit-Canvas über mehrere App-Instanzen.              | Gemeinsamer Kanal (PostgreSQL LISTEN/NOTIFY) oder Sticky Sessions                               | Later | ⬜     | M     |
| M9  | Nachrichten-Limit für WebSocket-Verbindungen.            | Begrenzung je Verbindung und Person; heute nur Größenlimit je Nachricht                         | Later | ⬜     | S     |
| M10 | Virenprüfung hochgeladener Dateien.                      | ClamAV o. ä. on-premise vor dem Speichern; betrifft E3, A11, D7                                 | Next  | ⬜     | M     |
| M11 | Übersicht der Hintergrundjobs für Betreiber.             | Letzte Läufe, Fehler, erneut ausführen; heute nur Logs                                          | Later | ⬜     | S     |
| M12 | Darstellungsfehler aus dem ersten Feedback beheben.      | Überlaufende Texte, zu kleine Abstände; alle Seiten in Mobil-, Tablet- und Desktopbreite prüfen | Now   | 🔶     | M     |
| M13 | Die Plattform duzt (auch der KI-Assistent).              | Alle Texte, E-Mails und Prompts; ADR und Konvention in `AGENTS.md`; Umfang siehe O18            | Now   | ✅     | M     |

---

## N · Dateien und Ablagen

| ID  | Story                                                                                                          | Akzeptanzkriterien                                                                                   | Prio  | Status | Größe |
| --- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----- | ------ | ----- |
| N1  | Als Nutzer:in verlinke ich Dateien (z. B. ein Gesprächsprotokoll in der Nextcloud) an Team, Aufgabe und Notiz. | Titel und `https:`-Link; öffnet im neuen Tab; die Plattform ruft nichts ab; Rechte wie das Objekt    | Now   | ⬜     | S     |
| N2  | Als Organisation binde ich eine Nextcloud an.                                                                  | WebDAV mit OAuth; Dateiauswahl; Ordner je Team; nur serverseitig über den abgesicherten Abrufer; ADR | Later | ⬜     | L     |

---

## Technische Schulden

| ID  | Thema                                                                       | Details                                                                                                                                                                                                                                                               | Prio        |
| --- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| T1  | **Oberflächen nur teilweise im Browser geprüft** – erledigt in Session 2    | Alle in Session 1 offenen Oberflächen haben jetzt Browser-Tests mit axe (`e2e/tests/forms.spec.ts`, `canvas.spec.ts`). Neue Oberflächen bekommen ihren Test in derselben Story (Definition of Done).                                                                  | ✅          |
| T2  | **Prüfung der Übersetzungsschlüssel fehlt** – erledigt in Session 2         | `pnpm i18n:check` (Teil von `pnpm check`) prüft statische und dynamische Schlüssel, Fehlercodes, doppelte Schlüssel und die Syntax der Texte; `--unused` listet nicht referenzierte Schlüssel.                                                                        | ✅          |
| T3  | **Hintergrundjobs nicht verdrahtet** – erledigt in Session 3                | pg-boss im Schema `pgboss` (Installation per `pnpm db:migrate` als Owner, die Laufzeitrolle hat nur DML-Rechte); `registerJob()` im Kern; erster Job: Fristenerinnerungen (ADR 0012). Einladungen und KI-Vorschläge laufen weiterhin synchron.                        | ✅          |
| T4  | **Identitätstabellen ohne RLS**                                             | `user`, `session`, `account`, `verification` sind global; Schutz nur in der Anwendung. Eigene Datenbankrolle für die Anmeldung prüfen.                                                                                                                                | Next        |
| T5  | **Embeddings leer** – erledigt in Session 4                                 | Vektoren je Abschnitt, hybride Suche aus Volltext und Vektor, Indexierung als Hintergrundjob (ADR 0016). Die Schwelle für Mistral ist noch nicht gemessen (T15).                                                                                                      | ✅          |
| T6  | **Fremdschlüssel prüfen nicht den Mandanten**                               | Zusammengesetzte Fremdschlüssel `(organization_id, id)` einführen; bis dahin gilt die Regel „IDs erst unter RLS laden“.                                                                                                                                               | Next        |
| T7  | **`membership` ist für die eigene Person organisationsübergreifend lesbar** | Notwendig für die Kontextauflösung. Jede Abfrage auf `membership` braucht einen expliziten Organisationsfilter.                                                                                                                                                       | Now (Regel) |
| T8  | **Kleine Kern-Erweiterungen aus den Modulen** – erledigt                    | Session 3: `recordAudit` und `definePublicHandler` liegen im Kern, `UiInput` kann `readonly`, `UiCheckbox` hat `srSuffix`. Session 5: Icons `arrow-upward`/`arrow-downward`, `UiKanban` im UI-Layer.                                                                  | ✅ Next     |
| T9  | **E-Mail-Texte im Servercode** – erledigt in Session 8                      | Session 4: `fill()` liegt im Kern (`layers/core/shared/text.ts`); Erinnerungsmail, iCal und Wochenüberblick lesen ihre Texte aus der `de.json` ihres Layers. Session 8: Einladung und Passwort-Reset ebenso – erledigt.                                               | ✅          |
| T10 | **Modell-Maske ist groß**                                                   | 162 Eingabefelder auf einer Seite; in Schritte je Dimension aufteilen.                                                                                                                                                                                                | Later       |
| T11 | **S3-Treiber nicht zur Laufzeit geprüft**                                   | Standard ist das Dateisystem. SeaweedFS läuft in Compose, der S3-Pfad wurde nicht durchgetestet.                                                                                                                                                                      | Next        |
| T12 | **TypeScript 6 statt 7, Node 24 statt 26**                                  | Anheben, sobald `typescript-eslint` TS 7 unterstützt bzw. Node 26 LTS ist (ADR 0001).                                                                                                                                                                                 | Later       |
| T13 | **Layer-Abhängigkeiten nicht technisch erzwungen**                          | Die erlaubte Richtung steht in `AGENTS.md`; eine Lint-Regel fehlt.                                                                                                                                                                                                    | Later       |
| T14 | **Dateien bei Kaskaden-Löschung** – erledigt in Session 7                   | Löschen eines Teams (M3) entfernt die Dateien aller Module nach dem Commit; Module nennen sie über `registerTeamFileSource` im Kern. Beim Löschen einer Organisation (I8) ebenso vorsehen.                                                                            | Next        |
| T15 | **Claude und Mistral nicht gegen echte Dienste geprüft**                    | Lokal (Ollama) sind Chat, Streaming und Embeddings echt geprüft. Claude ist über den `fetch`-Haken des SDK getestet, Mistral nur mit Test-Providern; die Ähnlichkeitsschwelle für `mistral-embed` (0,72) ist geschätzt. Vor dem Einschalten mit Testschlüssel prüfen. | Next        |
| T16 | **Integrationstests teilen eine Datenbank**                                 | Die Seed-Datenbank wird je Lauf einmal zurückgesetzt; Tests, die Seed-Daten ändern, müssen sie in `afterAll` wiederherstellen (Session 4: der Digest-Test brach so den CRM-Listentest je nach Reihenfolge). Transaktion je Datei prüfen.                              | Later       |
| T17 | **News-Abruf ohne Proxy**                                                   | Hochschulnetze erlauben ausgehende Anfragen oft nur über einen Proxy; der abgesicherte Abrufer (ADR 0019) kann das noch nicht. Proxy per ENV, die Prüfung der Zieladresse bleibt beim Server.                                                                         | Next        |
| T18 | **Lücken im Löschkonzept**                                                  | Abgerufene News-Meldungen und Termine ohne Team werden nicht automatisch gelöscht; Konten nur über I9. Die Regeltexte (`retention` in `module.ts`) landen im Browser-Bundle (rund 5 KB).                                                                              | Next        |

## Offene Fragen (brauchen eine Entscheidung von Menschen)

| ID  | Frage                                                                                                                            | Hintergrund                                                                                                                                                                                                                                                                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O1  | **Lizenz und Marke des Reifegrad-Modells.** Dürfen Aufbau und Bezeichnungen am KTH Innovation Readiness Level angelehnt bleiben? | Das mitgelieferte Modell ist eigenständig formuliert und im Code neutral als „Readiness-Modell“ benannt. Aufbau (sechs Dimensionen, neun Stufen) und der Begriff „Innovation Readiness Level“ sind angelehnt. Vor produktivem Einsatz Lizenz- und Markenlage des KTH-Modells prüfen lassen.      |
| O2  | **Rolle Admin:** Soll es Admins ohne Einblick in Fachdaten geben?                                                                | Aktuell gehört der Admin zum Beratungsteam und sieht alles in der Organisation.                                                                                                                                                                                                                  |
| O3  | ✅ **Externe KI-Anbieter** – entschieden in Session 4: zulässig sind Claude, Mistral und lokale Modelle (ADR 0015).              | Weitere Anbieter brauchen ein neues ADR. Offen bleibt nur der Abschluss der Auftragsverarbeitungsverträge durch die jeweilige Organisation vor dem Einschalten von Claude oder Mistral (Hinweis auf „KI-Einstellungen“).                                                                         |
| O4  | ✅ **Gilt das Team-Opt-in auch für das Beratungsteam?** – entschieden in Session 5: nur bei externen Modellen (ADR 0018).        | Bei einem Modell in der eigenen Infrastruktur dürfen Admins und Berater:innen auch nicht freigegebene Bereiche nutzen; das KI-Audit-Log vermerkt das (`consent_waived`). Externe Modelle erhalten nur Freigegebenes. Für Gründer:innen gilt ihre eigene Freigabe immer.                          |
| O5  | **Exportformat der bestehenden Gründerplattform.**                                                                               | Der Import ist ein Platzhalter mit eigenem JSON/CSV-Format.                                                                                                                                                                                                                                      |
| O6  | **Objektspeicher in Produktion.**                                                                                                | MinIO-Images sind nicht mehr öffentlich abrufbar (ADR 0010). Lokal läuft SeaweedFS; für den Betrieb entscheiden (Hoster-S3, SeaweedFS, Garage).                                                                                                                                                  |
| O7  | **Hosting und Betrieb:** on-premise oder deutscher Hoster, wer betreibt Backups und Updates?                                     | Bestimmt Session 9.                                                                                                                                                                                                                                                                              |
| O8  | **Wer darf Bewertungsrunden starten und abschließen?**                                                                           | Aktuell startet jede Seite ihre Bewertung; die Runde schließt automatisch, wenn beide abgegeben sind.                                                                                                                                                                                            |
| O9  | **Aufbewahrung:** Wie lange bleiben Bewertungen, Chats und Audit-Logs gespeichert?                                               | Session 7 hat Fristen **vorgeschlagen** und umgesetzt (`docs/retention.md`, ADR 0022): Protokoll 3 Jahre, KI-Protokoll 2 Jahre, KI-Gespräche 1 Jahr nach der letzten Nachricht, Teamdaten bis zur Löschung des Teams. Mit der oder dem Datenschutzbeauftragten bestätigen oder anpassen.         |
| O10 | **Typische Schutzrechtsfristen fachlich prüfen lassen.**                                                                         | Die Vorschläge (Prioritätsjahr, PCT 30 Monate, Prüfungsantrag 7 Jahre, Verlängerung) sind als Orientierung gekennzeichnet. Vor dem Einsatz von Patentverwertung oder Kanzlei gegenlesen lassen.                                                                                                  |
| O11 | **Kalender-Abo und Online-Kalender.**                                                                                            | Wer den Link bei Google oder Apple abonniert, gibt Termintitel und Teamnamen an diese Anbieter. Die Oberfläche weist darauf hin; ob das Abo dort erlaubt ist, entscheidet die Organisation (Datenschutzbeauftragte).                                                                             |
| O12 | **Wer bekommt Fristerinnerungen?**                                                                                               | Aktuell alle aktiven Mitglieder des Teams und die zuständige Beratung, ohne Abmeldung (siehe E6).                                                                                                                                                                                                |
| O13 | ✅ **Wer bekommt den Wochenüberblick?** – entschieden in Session 5: bleibt wie gebaut.                                           | Alle aktiven Admins und Berater:innen montags um 7 Uhr mit allen Teams, die sie sehen dürfen; abbestellbar. Eine Auswahl „nur meine Teams“ bleibt als H14 (Later) im Backlog.                                                                                                                    |
| O14 | **Reicht die Pseudonymisierung für externe Modelle?**                                                                            | Ersetzt werden Namen der Mitglieder der Organisation, E-Mail-Adressen und Telefonnummern (ADR 0017). Namen ohne Konto, Firmen und Adressen gehen im Klartext hinaus, soweit die Datenklassen-Matrix sie durchlässt. Mit der Datenschutzbeauftragten klären, ob das genügt oder H13 nötig ist.    |
| O15 | **Finanzplanung fachlich prüfen lassen.**                                                                                        | Kennzahlen (Kapitalbedarf, Finanzierungslücke, Gewinnschwelle), die vereinfachte Liquiditätsrechnung und die Vorgaben der Szenarien (80 %/110 %/3 Monate, 120 %/100 %) mit der Gründungsberatung oder einer Steuerberatung gegenlesen, bevor Teams die Zahlen für Bank oder Förderantrag nutzen. |
| O16 | **Organisations-Export: Wofür genau?**                                                                                           | Datenpaket je Team, Listenexporte und Datenauskunft gibt es (Session 7). Ein Export der ganzen Organisation (K3) braucht ein Ziel: Umzug auf eine andere Plattform, Archiv beim Ende der Nutzung oder Prüfung? Davon hängen Format und Umfang ab.                                                |
| O17 | **Fragen der Erstanfrage (B12).**                                                                                                | Ablauf und Fragen des bisherigen MS-Forms-Formulars werden gebraucht; dazu: wer bekommt die Anfrage, wie lange bleibt sie gespeichert?                                                                                                                                                           |
| O18 | ✅ **Duzen überall?** – entschieden in Session 9: ja, für alle Rollen, E-Mails und den KI-Assistenten (ADR 0025).                | Gilt das Du auch für Beratungsteam, Admins und E-Mails oder nur gegenüber Gründer:innen (M13)?                                                                                                                                                                                                   |
| O19 | **Was fehlt beim Aufgabenmanagement?**                                                                                           | Aufgaben mit Frist, Zuständigkeit und Status für Teams gibt es. Offen: Übersicht überfälliger Aufgaben aller Teams, Erinnerung an Fristen, Unteraufgaben oder Fortschritt?                                                                                                                       |
| O20 | **Braucht es einen Chat?**                                                                                                       | Kontakte weitergeben geht auch ohne Chat (B13). Ein Chat zwischen Beratung und Teams wäre ein eigenes, großes Modul.                                                                                                                                                                             |
| O21 | **Wie weit soll die Dateianbindung gehen?**                                                                                      | Erst Links auf Dateien (N1), echte Nextcloud-Anbindung (N2) nur bei Bedarf.                                                                                                                                                                                                                      |
