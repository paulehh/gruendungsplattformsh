import { writeFileSync } from 'node:fs'
import { modules } from '#gp/modules'
import type { RetentionOwner, RetentionRule } from '../layers/core/shared/retention'
import { describeDays, isAgeRetention } from '../layers/core/shared/retention'
import { MODULE_TITLE } from './lib/module-titles'

/**
 * Generates docs/retention.md (deletion concept, M3) from the retention rules
 * in the module definitions – the same rules the daily job carries out.
 * Run with `pnpm docs:retention`.
 */
const OWNER_LABEL: Record<RetentionOwner, string> = {
  team: 'mit dem Gründungsteam',
  account: 'mit dem Konto der Person',
  parent: 'mit dem übergeordneten Eintrag',
  organization: 'mit der Organisation',
}
const COLUMN_LABEL: Record<string, string> = {
  created_at: 'Anlage',
  updated_at: 'letzter Änderung',
  expires_at: 'Ablauf',
}

function deletion(rule: RetentionRule): string {
  if (!isAgeRetention(rule)) return OWNER_LABEL[rule.deletedWith]
  const after = COLUMN_LABEL[rule.after] ?? `\`${rule.after}\``
  return `**automatisch ${describeDays(rule.days)} nach ${after}**`
}

const cell = (text: string) => text.replaceAll('|', '\\|')

const lines: string[] = [
  '# Löschkonzept',
  '',
  '> Generiert aus den Moduldefinitionen (`retention` in `layers/*/module.ts`) mit',
  '> `pnpm docs:retention`. Nicht von Hand bearbeiten.',
  '',
  'Jede Tabelle der Plattform hat einen Zweck und einen Löschweg. Ein Unit-Test',
  '(`layers/core/tests/unit/retention.test.ts`) schlägt fehl, sobald eine Tabelle ohne Regel',
  'hinzukommt. Fristen mit „automatisch“ setzt der tägliche Job `core.retention.purge` um',
  '(3:30 Uhr, je Organisation in eigener Transaktion). Alles andere wird gelöscht, wenn der',
  'übergeordnete Eintrag gelöscht wird (Fremdschlüssel mit Kaskade):',
  '',
  '- **Gründungsteam:** Admins löschen archivierte Teams auf der Teamseite – mit allen Daten aller',
  '  Module und den Dateien im Objektspeicher. Das Protokoll vermerkt die Löschung.',
  '- **Konto:** Admins entfernen eine Person auf „Nutzer:innen“ (I9, ADR 0023). In dieser',
  '  Organisation werden ihre eigenen Einträge gelöscht (Mitgliedschaft, Teamzuordnung,',
  '  Einstellungen, KI-Gespräche); was sie geschrieben hat, bleibt ohne ihren Namen. Gehört sie',
  '  danach keiner Organisation mehr an, wird ihr Konto gelöscht. Welche Spalten das betrifft,',
  '  ergibt sich aus den Fremdschlüsseln auf `user` (Kaskade = löschen, sonst anonymisieren).',
  '- **Organisation:** Löschen einer ganzen Organisation erfolgt durch den Betrieb (I8).',
  '',
  'Die Fristen sind ein **Vorschlag** (O9) und vor dem Einsatz mit der oder dem',
  'Datenschutzbeauftragten der Organisation abzustimmen. Personen erhalten Auskunft über ihre',
  'Daten über die Datenauskunft (J3, `/admin/datenauskunft`).',
  '',
  '## Automatische Löschung',
  '',
  '| Tabelle | Zweck | Frist |',
  '| ------- | ----- | ----- |',
]

const ordered = [...modules].sort((a, b) =>
  a.id === 'core' ? -1 : b.id === 'core' ? 1 : a.id.localeCompare(b.id),
)
for (const mod of ordered) {
  for (const [table, rule] of Object.entries(mod.retention ?? {})) {
    if (!isAgeRetention(rule)) continue
    lines.push(
      `| \`${table}\` | ${cell(rule.purpose)} | ${describeDays(rule.days)} nach ${COLUMN_LABEL[rule.after] ?? rule.after} |`,
    )
  }
}

for (const mod of ordered) {
  const entries = Object.entries(mod.retention ?? {})
  if (!entries.length) continue
  lines.push(
    '',
    `## ${MODULE_TITLE[mod.id] ?? mod.id}`,
    '',
    '| Tabelle | Zweck | Gelöscht | Hinweis |',
    '| ------- | ----- | -------- | ------- |',
  )
  for (const [table, rule] of entries) {
    lines.push(
      `| \`${table}\` | ${cell(rule.purpose)} | ${deletion(rule)} | ${cell(rule.note ?? '')} |`,
    )
  }
}
lines.push('')

writeFileSync('docs/retention.md', lines.join('\n'))
