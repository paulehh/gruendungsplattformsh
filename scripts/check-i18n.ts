/**
 * `pnpm i18n:check` – part of `pnpm check`. Verifies that every translation
 * key used in the code exists, every thrown error code has a text and every
 * text compiles with vue-i18n. `--unused` additionally lists keys that no
 * code refers to (informational: keys built at runtime are not detectable).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { MessageFile, SourceFile } from './lib/i18n-check'
import { checkI18n } from './lib/i18n-check'

const root = process.cwd()
const SOURCE_DIRS = ['app', 'layers']
const SKIP_DIRS = new Set(['node_modules', 'tests', '.nuxt', '.output'])

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

const files = SOURCE_DIRS.flatMap((dir) => walk(join(root, dir)))
const sources: SourceFile[] = files
  .filter((path) => /\.(vue|ts)$/.test(path))
  .map((path) => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }))
const messages: MessageFile[] = files
  .filter((path) => /\/i18n\/locales\/de\.json$/.test(path))
  .sort()
  .map((path) => ({
    path: relative(root, path),
    messages: JSON.parse(readFileSync(path, 'utf8')) as unknown,
  }))

const result = checkI18n(sources, messages)

if (process.argv.includes('--unused')) {
  for (const key of result.unused) console.log(`unused: ${key}`)
}
if (result.errors.length) {
  for (const error of result.errors) console.error(error)
  console.error(`\ni18n check failed: ${result.errors.length} problem(s)`)
  process.exit(1)
}
console.log(
  `i18n check passed: ${result.keyCount} keys, ${result.usageCount} usages, ${result.unused.length} not referenced statically`,
)
