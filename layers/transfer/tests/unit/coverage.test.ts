import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import { user } from '../../../core/server/db/schema'
import { coreExportSource } from '../../server/services/builtin-sources'
import type { ExportSource } from '../../server/services/sources'

/**
 * Completeness of the subject access (Art. 15 GDPR): every column in every
 * schema that references a person must be disclosed by some export source.
 * A new module with a `user` foreign key fails here until it registers one.
 */
const layersDir = fileURLToPath(new URL('../../..', import.meta.url))

/** Imports `<layer>/<path>` of every layer that has the file. */
async function importFromLayers(path: string): Promise<Record<string, unknown>[]> {
  const files = readdirSync(layersDir)
    .map((layer) => join(layersDir, layer, path))
    .filter((file) => existsSync(file))
    .sort()
  return Promise.all(
    files.map(
      async (file) =>
        (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Record<string, unknown>,
    ),
  )
}

const schemas = await importFromLayers('server/db/schema.ts')
const exportModules = await importFromLayers('server/services/data-export.ts')

function personColumns(): string[] {
  const columns = new Set<string>()
  for (const schema of schemas) {
    for (const value of Object.values(schema)) {
      if (!is(value, PgTable)) continue
      const config = getTableConfig(value)
      for (const fk of config.foreignKeys) {
        const reference = fk.reference()
        if (reference.foreignTable !== user) continue
        for (const column of reference.columns) columns.add(`${config.name}.${column.name}`)
      }
    }
  }
  return [...columns].sort()
}

function sources(): ExportSource[] {
  const found: ExportSource[] = [coreExportSource]
  for (const mod of exportModules) {
    for (const value of Object.values(mod)) {
      if (value && typeof value === 'object' && 'subjectColumns' in value) {
        found.push(value as ExportSource)
      }
    }
  }
  return found
}

describe('subject access coverage', () => {
  it('finds the schemas and sources of all modules', () => {
    expect(schemas.length).toBeGreaterThanOrEqual(10)
    expect(sources().map((source) => source.id)).toEqual(
      expect.arrayContaining([
        'core',
        'admin',
        'crm',
        'readiness',
        'knowledge',
        'assistant',
        'canvas',
        'ip',
        'news',
        'leads',
        'finance',
      ]),
    )
  })

  it('discloses every column that references a person', () => {
    const covered = new Set(sources().flatMap((source) => source.subjectColumns))
    const missing = personColumns().filter((column) => !covered.has(column))
    expect(missing).toEqual([])
  })

  it('declares only columns that exist', () => {
    const existing = new Set(personColumns())
    const unknown = sources()
      .flatMap((source) => source.subjectColumns)
      .filter((column) => !existing.has(column))
    expect(unknown).toEqual([])
  })

  it('has a subject part wherever person columns are declared', () => {
    for (const source of sources()) {
      if (source.subjectColumns.length) expect(source.subject, source.id).toBeTypeOf('function')
    }
  })
})
