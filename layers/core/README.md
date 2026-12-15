# Layer `core` – gemeinsamer Kern

Mandanten, Anmeldung, Rechte, Modul-Registry sowie die Daten, die mehrere Module brauchen
(Gründungsteams, Hochschulen, Betreuungsphasen, Aufgaben, Protokoll). Immer aktiv.

| Bereich                                                                   | Wo                                                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Policy-Schicht (Rollen, Reichweiten, `createPolicy`)                      | `shared/policy.ts`                                                                    |
| Moduldefinition (`defineModule`) und Registry                             | `shared/modules.ts`, `modules/registry.ts` → `#gp/modules`                            |
| Schema mit RLS, Helfer (`tenantIsolation`)                                | `server/db/schema.ts`, `server/db/helpers.ts`                                         |
| Mandantenkontext (`withTenant`, `withUser`, `withInvitationToken`)        | `server/db/client.ts`                                                                 |
| Request-Kontext (`buildContext`, `requireContext`)                        | `server/services/context.ts`, `server/utils/context.ts`                               |
| Handler-Wrapper (`defineApiHandler`, `defineContextHandler`, `parseBody`) | `server/utils/handler.ts`                                                             |
| Anmeldung (Better Auth)                                                   | `server/utils/auth.ts`, `server/api/auth/[...all].ts`                                 |
| Sicherheits-Kopfzeilen, CSP-Nonce, CSRF                                   | `server/middleware/00.security.ts`, `server/plugins/csp-nonce.ts`                     |
| Konfiguration (einzige Stelle mit `process.env`)                          | `server/env.ts`                                                                       |
| Dateien, E-Mail, Logger, Rate-Limit, Protokoll                            | `server/utils/*`                                                                      |
| Protokoll ohne Request (`recordAudit`), öffentliche Endpunkte             | `server/services/audit.ts`, `definePublicHandler` in `server/utils/handler.ts`        |
| Hintergrundjobs (`registerJob`, pg-boss, ADR 0012)                        | `server/services/jobs.ts`, `server/plugins/jobs.ts`                                   |
| Kalendertage in Europe/Berlin (`todayKey`, `addDays`, `addMonthsToDay`)   | `shared/time.ts`                                                                      |
| Downloads: ZIP, XLSX, CSV ohne Bibliothek, `sendDownload`, `fileSlug`     | `server/services/zip.ts`, `xlsx.ts`, `csv.ts`, `download.ts`, `shared/text.ts`        |
| Module je Gründungsteam (`team_module`, `teamIdsWithModule`, ADR 0029)    | `server/services/team-modules.ts`, `app/components/CoreTeamModules.vue`               |
| Teams und Aufgaben                                                        | `server/services/teams.ts`, `server/services/tasks.ts`, `app/components/TaskList.vue` |
| Links zu Dateien (`link`, `linkCreateSchema`, N1)                         | `shared/links.ts`, `server/services/links.ts`, `app/components/CoreLinks.vue`         |
| Sitzung, Rechte, Navigation im Client                                     | `app/composables/*`, `app/middleware/auth.global.ts`                                  |
| Farbkontrast und Theme-Stylesheet                                         | `shared/color.ts`, `shared/theme.ts`                                                  |
| Demo-Daten                                                                | `server/db/seed.ts`, `shared/demo.ts`                                                 |

Regeln, die hier gelten: `shared/` und `server/db|services/` nutzen nur explizite Importe (laufen auch
in Skripten und Tests ohne Nitro). `module.ts` ist isomorph. Offene Punkte: `BACKLOG.md` (T4, T6, T7, T8).
