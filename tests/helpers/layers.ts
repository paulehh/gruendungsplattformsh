import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { is } from 'drizzle-orm'
import type { PgTable as PgTableType } from 'drizzle-orm/pg-core'
import { PgTable } from 'drizzle-orm/pg-core'

const layersDir = fileURLToPath(new URL('../../layers', import.meta.url))

/** Imports `layers/<layer>/<path>` of every layer that has the file, keyed by layer. */
export async function importFromLayers(
  path: string,
): Promise<Array<{ layer: string; exports: Record<string, unknown> }>> {
  const layers = readdirSync(layersDir)
    .filter((layer) => existsSync(join(layersDir, layer, path)))
    .sort()
  return Promise.all(
    layers.map(async (layer) => ({
      layer,
      exports: (await import(
        /* @vite-ignore */ pathToFileURL(join(layersDir, layer, path)).href
      )) as Record<string, unknown>,
    })),
  )
}

/** All Drizzle tables of all layers with the layer that defines them. */
export async function tablesOfLayers(): Promise<Array<{ layer: string; table: PgTableType }>> {
  const schemas = await importFromLayers('server/db/schema.ts')
  return schemas.flatMap(({ layer, exports }) =>
    Object.values(exports)
      .filter((value): value is PgTableType => is(value, PgTable))
      .map((table) => ({ layer, table })),
  )
}
