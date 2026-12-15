# Architecture Decision Records

Je Entscheidung eine Datei: Kontext, Entscheidung, Alternativen, Konsequenzen.
Neue ADRs fortlaufend nummerieren; überholte Entscheidungen nicht löschen, sondern mit Status „abgelöst durch …“ versehen.

| Nr.                                                            | Thema                                                                                   | Status                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------- |
| [0001](0001-tech-stack-und-versionen.md)                       | Tech-Stack und Versionen                                                                | akzeptiert                          |
| [0002](0002-modularisierung-ueber-nuxt-layers.md)              | Modularisierung über Nuxt Layers und Modul-Registry                                     | akzeptiert                          |
| [0003](0003-mandantentrennung-mit-row-level-security.md)       | Mandantentrennung mit organization_id und Row Level Security                            | akzeptiert                          |
| [0004](0004-authentifizierung-mit-better-auth.md)              | Authentifizierung mit Better Auth, eigene Mitgliedschaften                              | akzeptiert                          |
| [0005](0005-deklarative-policy-schicht.md)                     | Eine deklarative Policy-Schicht für UI, API und KI                                      | akzeptiert                          |
| [0006](0006-ki-provider-und-datenklassen.md)                   | KI: Provider-Abstraktion, Datenklassen, Opt-in und Audit                                | akzeptiert                          |
| [0007](0007-echtzeit-kollaboration-mit-yjs.md)                 | Echtzeit-Kollaboration mit Yjs                                                          | angenommen – umgesetzt in Session 2 |
| [0008](0008-kern-ux-und-ui-bibliotheken.md)                    | KERN UX, Theming und Auswahl der UI-Bibliotheken                                        | akzeptiert                          |
| [0009](0009-sicherheit-im-browser.md)                          | Sicherheit im Browser: CSP, keine CDNs, CSRF, Rate-Limits                               | akzeptiert                          |
| [0010](0010-objektspeicher-seaweedfs-statt-minio.md)           | Objektspeicher: SeaweedFS statt MinIO für die lokale Umgebung                           | akzeptiert                          |
| [0011](0011-suche-und-rag-mit-postgres-volltext.md)            | Suche und RAG: PostgreSQL-Volltext jetzt, pgvector vorbereitet                          | akzeptiert                          |
| [0012](0012-hintergrundjobs-mit-pg-boss.md)                    | Hintergrundjobs mit pg-boss                                                             | angenommen – umgesetzt in Session 3 |
| [0013](0013-erweiterungspunkte-zwischen-modulen.md)            | Erweiterungspunkte zwischen Modulen                                                     | angenommen                          |
| [0014](0014-kalender-abo-mit-geheimem-link.md)                 | Kalender-Abo mit geheimem Link                                                          | angenommen                          |
| [0015](0015-zulaessige-ki-anbieter.md)                         | Zulässige KI-Anbieter: Claude, Mistral und lokale Modelle                               | angenommen                          |
| [0016](0016-semantische-suche-mit-pgvector.md)                 | Semantische Suche mit pgvector und hybrider Gewichtung                                  | angenommen                          |
| [0017](0017-pseudonymisierung-vor-externen-ki-aufrufen.md)     | Pseudonymisierung vor externen KI-Aufrufen                                              | angenommen                          |
| [0018](0018-team-opt-in-nur-fuer-externe-modelle.md)           | Team-Opt-in bindet das Beratungsteam nur bei externen Modellen                          | angenommen                          |
| [0019](0019-abruf-fremder-quellen-durch-den-server.md)         | Abruf fremder Quellen durch den Server (News)                                           | angenommen                          |
| [0020](0020-finanzplanung-geld-szenarien-export.md)            | Finanzplanung: Geldbeträge, Szenarien, Diagramm und Export                              | angenommen                          |
| [0021](0021-datenexport-und-datenauskunft.md)                  | Datenexport und Datenauskunft über eine Registry in `transfer`                          | angenommen                          |
| [0022](0022-loeschkonzept-und-sicherungen.md)                  | Löschkonzept in den Moduldefinitionen, Sicherungen außerhalb der Anwendung              | angenommen                          |
| [0023](0023-personen-entfernen-ueber-fremdschluesselregeln.md) | Personen entfernen über die Regeln der Fremdschlüssel                                   | angenommen                          |
| [0024](0024-plattformbetrieb-ohne-mitgliedschaft.md)           | Plattformbetrieb (Super-Admin) ohne Mitgliedschaft und ohne Einblick in Inhalte         | angenommen                          |
| [0025](0025-die-plattform-duzt.md)                             | Die Plattform duzt – überall                                                            | angenommen                          |
| [0026](0026-geteilte-unterhaltungen-mit-dem-assistenten.md)    | Geteilte Unterhaltungen mit dem Assistenten: Freigabe am Objekt, Sichtbarkeit je Angabe | angenommen                          |
| [0027](0027-umzug-per-komplettsicherung.md)                    | Umzug auf einen anderen Server per Komplettsicherung in der Oberfläche                  | angenommen                          |
| [0028](0028-sprache-je-person.md)                              | Sprache je Person – Deutsch als Referenz, Inhalte unübersetzt                           | angenommen                          |
| [0029](0029-module-je-gruendungsteam.md)                       | Module je Gründungsteam über die Policy                                                 | angenommen                          |
