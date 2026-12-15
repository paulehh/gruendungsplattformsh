import { writeFileSync } from 'node:fs'
import { modules } from '#gp/modules'
import { CONSENT_AREAS, DATA_CLASSES, defaultMatrix } from '../layers/assistant/shared/data-policy'
import type { Role, Scope } from '../layers/core/shared/policy'
import { ROLES } from '../layers/core/shared/policy'
import { MODULE_TITLE } from './lib/module-titles'

/**
 * Generates docs/permissions.md from the module definitions, so the document
 * cannot drift from what the policy layer actually enforces.
 * Run with `pnpm docs:permissions`.
 */
const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  advisor: 'Berater:in',
  founder: 'Gründer:in',
}
const SCOPE_LABEL: Record<Scope, string> = {
  org: 'ganze Organisation',
  team: 'eigenes Team',
  self: 'nur eigene',
  none: '–',
}
const DATA_CLASS_LABEL: Record<string, string> = {
  knowledge: 'Wissensdatenbank',
  team_internal: 'Teaminterna (Reifegrad, Aufgaben)',
  personal: 'Personenbezogene Daten',
  financial: 'Finanzdaten',
  ip_confidential: 'Schutzrechte und Vertrauliches',
}
const AREA_LABEL: Record<string, string> = {
  readiness: 'Reifegrad-Bewertungen',
  tasks: 'Aufgaben und Meilensteine',
  ip: 'Schutzrechte',
  advisory: 'Beratungsgespräche (Notizen, Anfragen, Termine)',
}
/** Data classes of the context sources per area (see the plugins registering them). */
const AREA_CLASSES: Record<string, string> = {
  readiness: 'Teaminterna',
  tasks: 'Teaminterna',
  ip: 'Schutzrechte und Vertrauliches',
  advisory: 'Personenbezogene Daten (Notizen, Anfragen), Teaminterna (Termine)',
}

const yes = (value: boolean) => (value ? 'ja' : 'nein')
const lines: string[] = [
  '# Rollen und Rechte',
  '',
  '> **Generiert** aus den Moduldefinitionen (`layers/*/module.ts`) mit `pnpm docs:permissions`.',
  '> Nicht von Hand bearbeiten – Rechte ändert man im jeweiligen `module.ts`.',
  '',
  '## Rollen',
  '',
  '| Rolle | Bedeutung |',
  '|---|---|',
  '| **Admin** | Verwaltet die Organisation (Nutzer:innen, Erscheinungsbild, Module, KI-Einstellungen). Gehört in Session 1 zugleich zum Beratungsteam und sieht dessen Daten. |',
  '| **Berater:in** | Projektmanager:in bzw. Gründungsberater:in. Sieht **alles innerhalb der eigenen Organisation**. |',
  '| **Gründer:in** | Mitglied eines Gründungsteams. Sieht nur das **eigene Team** und für alle freigegebene Inhalte. |',
  '',
  'Organisationen sehen einander nie: Jede fachliche Tabelle trägt `organization_id` und eine',
  'Row-Level-Security-Policy; die Policy-Schicht prüft zusätzlich jede Aktion.',
  '',
  '## Reichweiten',
  '',
  '| Reichweite | Bedeutung |',
  '|---|---|',
  '| ganze Organisation | alle Datensätze der eigenen Organisation |',
  '| eigenes Team | nur Datensätze eines Teams, dem die Person angehört |',
  '| nur eigene | nur Datensätze, die der Person selbst gehören |',
  '| – | kein Zugriff |',
  '',
  'Unbekannte Aktionen und Team-Rechte ohne Angabe des Teams werden abgelehnt (fail closed).',
  '',
  '## Matrix Rolle × Modul × Aktion',
]

const ordered = [...modules].sort(
  (a, b) => Number(a.status === 'planned') - Number(b.status === 'planned'),
)
for (const mod of ordered) {
  const planned =
    mod.status === 'planned' ? ` – in Vorbereitung (Session ${mod.plannedSession})` : ''
  lines.push('', `### ${MODULE_TITLE[mod.id] ?? mod.id}${planned}`, '')
  if (mod.platform) {
    lines.push(
      `Modul \`${mod.id}\`, kein Modul einer Organisation: Rollen in Organisationen haben hier keine Rechte. Zugang nur für Plattformbetreiber:innen (vergeben auf dem Server mit \`pnpm platform:operator\`) mit eingeschalteter Zwei-Faktor-Anmeldung (ADR 0024).`,
    )
    continue
  }
  const availability = mod.teamToggleable
    ? ', je Organisation abschaltbar und je Gründungsteam freizuschalten (Gründer:innen: nur für freigeschaltete Teams)'
    : mod.toggleable
      ? ', je Organisation abschaltbar'
      : ', immer aktiv'
  lines.push(`Modul \`${mod.id}\`${availability}.`, '')
  lines.push(
    `| Aktion | Bedeutung | ${ROLES.map((role) => ROLE_LABEL[role]).join(' | ')} |`,
    '|---|---|---|---|---|',
  )
  for (const [action, def] of Object.entries(mod.permissions)) {
    const cells = ROLES.map((role) => SCOPE_LABEL[def.rule[role] ?? 'none'])
    lines.push(`| \`${action}\` | ${def.description} | ${cells.join(' | ')} |`)
  }
}

lines.push(
  '',
  '## Ergänzende Sichtbarkeitsregeln',
  '',
  'Diese Regeln stehen im Code der Services und sind durch Integrationstests abgesichert:',
  '',
  '- **Aufgaben:** Gründer:innen sehen nur Aufgaben mit Sichtbarkeit „Team“; interne Aufgaben des Beratungsteams existieren für sie nicht (404).',
  '- **Reifegrad:** Entwürfe sieht nur die eigene Seite. Das Beratungsteam sieht die Selbstbewertung nach der Abgabe. Das Team sieht die Fremdbewertung erst, wenn es selbst abgegeben hat oder die Runde abgeschlossen ist.',
  '- **Vorschläge:** Gründer:innen sehen nur freigegebene und als Aufgabe zugewiesene Vorschläge.',
  '- **CRM:** Notizen sind intern. Termine sieht ein Team nur, wenn sie als „für das Team sichtbar“ markiert sind.',
  '- **Wissensdatenbank:** Gründer:innen sehen nur veröffentlichte Artikel für alle; Entwürfe und Artikel „nur Beratungsteam“ bleiben verborgen – auch in Suche und KI-Kontext.',
  '- **KI-Assistent:** Unterhaltungen sind privat. Auch Admins und Berater:innen können fremde Unterhaltungen nicht lesen; sichtbar ist nur die Zusammenfassung einer Gesprächsanfrage.',
  '- **Module je Gründungsteam (M15, ADR 0029):** Ein Modul, das je Team freigeschaltet wird, sehen Gründer:innen nur für Teams, bei denen es freigeschaltet ist – ihre Teamrechte dieses Moduls gelten nur für diese Teams, ohne ein solches Team verschwindet das Modul. Das Beratungsteam sieht immer alles. Fristen-Erinnerungen gehen dann nur an die Beratung; die KI-Freigabe eines Teams ohne Assistent gilt als nicht erteilt.',
  '- **Fremde Organisation → 404**, fremdes Team derselben Organisation → 403.',
  '',
  '## KI-Datenklassen',
  '',
  'Jedes Kontextstück, das an ein Modell gehen könnte, trägt eine Datenklasse. Vor jedem Aufruf wird',
  'gefiltert: (1) Matrix der Organisation je Modell, (2) Opt-in des Teams je Bereich. Was nicht',
  'durchkommt, wird nicht gesendet und im KI-Audit-Log als „zurückgehalten“ vermerkt.',
  '',
  '### Voreinstellung der Matrix (je Organisation unter „KI-Einstellungen“ änderbar)',
  '',
  '| Datenklasse | Modell in eigener Infrastruktur (Demo-Modell, lokales Modell) | Externer Dienst (Mistral API, Claude API) |',
  '|---|---|---|',
)
const internal = defaultMatrix({ external: false })
const external = defaultMatrix({ external: true })
for (const dataClass of DATA_CLASSES) {
  lines.push(
    `| ${DATA_CLASS_LABEL[dataClass]} (\`${dataClass}\`) | ${yes(internal[dataClass])} | ${yes(external[dataClass])} |`,
  )
}
lines.push(
  '',
  '### Opt-in je Gründungsteam',
  '',
  'Teamdaten werden nur verwendet, wenn das Team den Bereich selbst freigegeben hat (Voreinstellung: nein).',
  'Die Freigabe ändern können nur Mitglieder des Teams (`assistant.consent.manage`).',
  '',
  '| Bereich | Datenklasse | Voreinstellung |',
  '|---|---|---|',
  ...CONSENT_AREAS.map(
    (area) => `| ${AREA_LABEL[area]} (\`${area}\`) | ${AREA_CLASSES[area]} | nein |`,
  ),
  '',
  'Die eigene Nachricht im Chat geht immer an das gewählte Modell. Bei externen Diensten weist die',
  'Oberfläche darauf hin, keine vertraulichen Informationen einzugeben.',
  '',
)

writeFileSync('docs/permissions.md', lines.join('\n'))
console.log(`docs/permissions.md written (${modules.length} modules)`)
