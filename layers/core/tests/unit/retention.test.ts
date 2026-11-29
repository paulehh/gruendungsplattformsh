import { getTableConfig } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { tablesOfLayers } from '../../../../tests/helpers/layers'
import { describeDays, isAgeRetention } from '../../shared/retention'

/**
 * Completeness of the deletion concept (M3): every table of every layer has a
 * retention rule, declared by the module that owns the table; automatic
 * deletion refers to a real date column.
 */
const tables = (await tablesOfLayers()).map(({ layer, table }) => {
  const config = getTableConfig(table)
  return { layer, name: config.name, columns: config.columns.map((column) => column.name) }
})
const rules = modules.flatMap((mod) =>
  Object.entries(mod.retention ?? {}).map(([table, rule]) => ({ module: mod.id, table, rule })),
)

describe('retention', () => {
  it('has a rule for every table', () => {
    const declared = new Set(rules.map((entry) => entry.table))
    expect(tables.length).toBeGreaterThan(50)
    expect(tables.filter((table) => !declared.has(table.name)).map((table) => table.name)).toEqual(
      [],
    )
  })

  it('declares each table once, in the module that defines it', () => {
    const owners = new Map(tables.map((table) => [table.name, table.layer]))
    const wrong = rules
      .filter((entry) => owners.get(entry.table) !== entry.module)
      .map((entry) => `${entry.module}: ${entry.table}`)
    expect(wrong).toEqual([])
    expect(new Set(rules.map((entry) => entry.table)).size).toBe(rules.length)
  })

  it('deletes by age only along a date column of the table', () => {
    for (const { table: name, rule } of rules) {
      if (!isAgeRetention(rule)) continue
      const table = tables.find((entry) => entry.name === name)!
      expect(table.columns, name).toContain(rule.after)
      expect(rule.days, name).toBeGreaterThan(0)
      // Tables without organization are purged once, the others per organization.
      expect(Boolean(rule.global), name).toBe(!table.columns.includes('organization_id'))
    }
  })

  it('describes periods in words', () => {
    expect(describeDays(365)).toBe('1 Jahr')
    expect(describeDays(1095)).toBe('3 Jahre')
    expect(describeDays(90)).toBe('3 Monate')
    expect(describeDays(30)).toBe('1 Monat')
    expect(describeDays(14)).toBe('14 Tage')
  })
})
