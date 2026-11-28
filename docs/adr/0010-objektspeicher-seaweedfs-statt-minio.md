# ADR 0010: Objektspeicher: SeaweedFS statt MinIO für die lokale Umgebung

- **Status:** akzeptiert
- **Datum:** 2026-11-28 (Session 1)

## Kontext

Vorgesehen war ein S3-kompatibler Speicher mit MinIO in der lokalen Umgebung. Beim Aufsetzen am
2026-11-28 waren die Images `minio/minio` und `minio/mc` weder auf Docker Hub noch auf quay.io
abrufbar („repository does not exist“).

## Entscheidung

- Dateien laufen über eine **Abstraktion** (`putFile`/`getFile`/`deleteFile` auf Nitro-Storage) mit zwei
  Treibern: **Dateisystem (Standard)** und **S3-kompatibel**. Schlüssel tragen immer die
  Organisations-ID als Präfix.
- Als lokaler S3-Dienst läuft **SeaweedFS** (`chrislusf/seaweedfs`, Apache-2.0) in Docker Compose.
  Die Anwendung legt den Bucket beim Start selbst an, damit kein herstellerspezifisches Werkzeug
  nötig ist.

## Alternativen

- Garage (AGPL, EU-Projekt): geeignet, braucht aber mehr Einrichtungsschritte für einen einzelnen Knoten.
- RustFS: MinIO-ähnlich, noch jung.
- Nur Dateisystem: genügt für den Prototyp, verbaut aber den Weg zu mehreren Instanzen.

## Konsequenzen

- Abweichung vom vorgegebenen Stack; für die Produktion ist die Wahl offen (O6).
- Der S3-Pfad ist konfiguriert, aber in Session 1 nicht zur Laufzeit durchgetestet (Schuld T11).
- Das Image-Tag `latest` sollte vor produktiver Nutzung auf eine feste Version gesetzt werden.
