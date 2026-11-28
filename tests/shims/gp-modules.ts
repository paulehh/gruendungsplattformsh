/**
 * Stand-in for the `#gp/modules` registry outside Nuxt (Vitest, tsx scripts).
 * Mirrors what layers/core/modules/registry.ts generates at build time.
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { ModuleDefinition } from '../../layers/core/shared/modules'

const layersDir = fileURLToPath(new URL('../../layers', import.meta.url))

export const modules: ModuleDefinition[] = await Promise.all(
  readdirSync(layersDir)
    .map((layer) => join(layersDir, layer, 'module.ts'))
    .filter((file) => existsSync(file))
    .sort()
    .map(async (file) => (await import(/* @vite-ignore */ pathToFileURL(file).href)).default),
)

export type AppAction = string
