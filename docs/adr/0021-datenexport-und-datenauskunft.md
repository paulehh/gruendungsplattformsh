# ADR 0021: Datenexport und Datenauskunft über eine Registry im Modul `transfer`

- **Status:** angenommen
- **Datum:** 2026-11-29 (Session 7)
- **Ergänzt:** ADR 0013 (Erweiterungspunkte zwischen Modulen), ADR 0020 (XLSX/CSV ohne Bibliothek)

## Kontext

Session 7 sollte drei Exporte liefern: die Datenauskunft über eine Person nach Art. 15 DSGVO (J3),
ein Datenpaket je Gründungsteam (J4) und Listenexporte im CRM (J1). Die Daten liegen in zwölf
Modulen; jedes kennt nur seine eigenen Tabellen und Rechte. Zu entscheiden war:

1. Wie kommt `transfer` an die Daten aller Module, ohne deren Tabellen zu lesen?
2. Was gehört in die Auskunft – auch Daten abgeschalteter Module, auch interne Notizen?
3. Wie wird sichergestellt, dass ein neues Modul die Auskunft nicht unvollständig macht?
4. Werden Pakete gespeichert oder im Hintergrund erzeugt?

## Entscheidung

- **Erweiterungspunkt `registerExportSource` im Modul `transfer`** (Muster aus ADR 0013): Jedes
  Modul meldet in `server/plugins/data-export.ts` eine Quelle aus `server/services/data-export.ts` an.
  Eine Quelle liefert `subject(db, ctx, person)` (alles über die Person) und/oder
  `team(db, ctx, teamId)` (alles, was `ctx` über das Team lesen darf) als Tabellen mit typisierten
  Spalten (`text`, `number`, `money` in Cent, `date`, `datetime`, `boolean`) und deutschen Titeln aus
  der `de.json` des Moduls. `transfer` schreibt daraus Pakete und Listen und kennt keine fremden
  Tabellen. Die Kern-Daten (Konto, Sitzungen, Mitgliedschaft, Aufgaben, Einladungen, Protokoll)
  meldet `transfer` selbst an, weil der Kern unter ihm liegt.
- **Datenauskunft (J3) nur für Admins**, über alle Module – **auch abgeschaltete**: Die Daten
  existieren weiter und gehören zur Auskunft. Enthalten sind auch die internen Notizen des
  Beratungsteams zu den Teams der Person, weil sie die Person betreffen; die Seite erinnert daran, sie
  vor der Herausgabe auf Rechte Dritter zu prüfen (Art. 15 Abs. 4). Gespräche mit dem
  KI-Assistenten erscheinen nur mit Anzahl und Zeitpunkten: Sie sind privat, auch gegenüber den Admins,
  die die Auskunft erstellen; die Inhalte sieht die Person selbst im Assistenten. Nie enthalten sind
  Passwort-Hashes, Sitzungs-Tokens und Token-Hashes. Das Paket enthält die Angaben nach Art. 15
  Abs. 1 (Zwecke, Empfänger, Dauer, Rechte) und, falls hinterlegt, die Datenschutzerklärung der
  Organisation.
- **Vollständigkeit per Test:** Jede Quelle nennt in `subjectColumns` die Spalten mit Fremdschlüssel
  auf `user`, die sie offenlegt. Ein Unit-Test liest alle Schemas und schlägt fehl, sobald eine solche
  Spalte von keiner Quelle abgedeckt ist.
- **Team-Paket (J4)** für Gründer:innen (eigenes Team) und das Beratungsteam (jedes Team); jede Quelle
  prüft ihre Rechte selbst, interne Notizen bleiben für Gründer:innen draußen, abgeschaltete Module
  fehlen. Dateien der Module (z. B. die Finanzplanung als XLSX) liegen unter `dateien/` (englisch `files/`, ADR 0028).
- **Ein Paketformat:** ZIP mit `LIESMICH.txt`, `daten.xlsx` (Übersicht und ein Blatt je Bereich),
  `daten.json` (Format `gruendungsplattform.export`, Version 1, maschinenlesbar nach Art. 20) und einer
  CSV je Bereich. Listenexporte (J1) sind eine einzelne Datei (XLSX, CSV oder JSON) mit denselben
  Zellregeln. ZIP-, XLSX- und CSV-Schreiber liegen seit dieser Session im Kern
  (`core/server/services/zip.ts`, `xlsx.ts`, `csv.ts`, `download.ts`).
- **Synchron, nichts gespeichert:** Pakete und Listen entstehen bei der Anfrage und gehen direkt als
  `attachment` (`nosniff`, `no-store`) hinaus; jeder Download steht im Protokoll
  (`transfer.subject_access.created`, `transfer.team_export.created`, `transfer.list.exported` mit
  Liste, Format, Filtern und Anzahl – ohne Suchbegriff). Listen über 10.000 Zeilen lehnt der Server
  ab (`export_too_large`); eine solche Datei entsteht in unter 100 ms.
- **`transfer` ist nicht abschaltbar**, weil die Auskunft eine gesetzliche Pflicht ist.

## Alternativen

- **`transfer` liest die Tabellen aller Module direkt:** weniger Code, aber jede Schemaänderung eines
  Moduls bräche die Auskunft unbemerkt, und Rechte würden doppelt geprüft.
- **Pakete als Hintergrundjob mit gespeicherter Datei** (Entwurf aus Session 1, Tabelle
  `transfer_job`): nötig bei großen Datenmengen, aber eine gespeicherte Auskunft ist eine weitere Kopie
  personenbezogener Daten mit eigener Löschfrist. Die Datenmengen einer Gründungsberatung (Hunderte
  Teams, Tausende Einträge) erlauben die synchrone Erzeugung; die Backlog-Anforderung
  „Hintergrundjob bei großen Mengen“ (J1) entfällt damit bewusst.
- **Auskunft nur aus eingeschalteten Modulen:** einfacher, aber unvollständig im Sinne von Art. 15.

## Konsequenzen

- Ein neues Modul mit Personenbezug braucht eine Exportquelle; der Vollständigkeitstest erzwingt das.
- Die Abhängigkeitsrichtung erweitert sich: Fachmodule hängen von `transfer` ab (nur Registry, Typen
  und `exportList`).
- Gründe von Gesprächsanfragen, die andere Layer ergänzen, brauchen serverseitig einen Namen: Das CRM
  führt dafür `registerConsultationReasons`, der Assistent meldet seine Gründe an.
- Offen: Import (J2) und ein Export der ganzen Organisation (zweiter Teil von K3).
