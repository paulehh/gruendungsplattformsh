import { baseCompile } from '@intlify/message-compiler'

/**
 * Static check of the translation keys: every key the code uses must exist
 * in one of the `layers/<id>/i18n/locales/de.json` files, every error code a
 * service throws needs an `errors.<code>` text, and every text must compile
 * with vue-i18n (`@`, `{`, `}` and `|` are special characters). Every other
 * language file of a layer (`en.json`) must match its de.json (M7).
 *
 * Pure functions – the CLI in scripts/check-i18n.ts reads the files.
 */

export interface SourceFile {
  path: string
  text: string
}

export interface MessageFile {
  path: string
  messages: unknown
}

export interface Usage {
  file: string
  line: number
  /** Exact key, or a pattern for template literals (`knowledge.type.${value}`). */
  key: string
  kind: 'static' | 'dynamic' | 'property' | 'error'
}

export interface CheckResult {
  errors: string[]
  /** Keys no static or dynamic usage refers to (informational only). */
  unused: string[]
  keyCount: number
  usageCount: number
}

/** Flattens nested messages into dotted leaf keys. Non-string leaves are reported. */
export function flattenMessages(
  value: unknown,
  prefix = '',
  out = new Map<string, unknown>(),
): Map<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flattenMessages(child, prefix ? `${prefix}.${key}` : key, out)
    }
  } else {
    out.set(prefix, value)
  }
  return out
}

function lineOf(text: string, index: number): number {
  let line = 1
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++
  return line
}

// `t('a.b')`, `$t("a.b")`, `te('a.b')`, `i18n.t('a.b')` – but not `emit('x')` or `set('x')`.
const STATIC_CALL = /(?<![\w$])\$?(?:t|te|tm)\(\s*(['"])([^'"\n]+?)\1/g
// `t(`a.${b}`)`
const DYNAMIC_CALL = /(?<![\w$])\$?(?:t|te|tm)\(\s*`([^`]+)`/g
// `labelKey: 'crm.nav.teams'` and friends (module definitions, option lists).
const KEY_PROPERTY = /\b\w*Key\s*:\s*'([a-z][\w-]*(?:\.[\w-]+)+)'/g
// Codes thrown by services and handlers; the client shows `errors.<code>`.
const ERROR_CODE =
  /(?:\bnotFound\(\s*'([\w-]+)'|\bconflict\(\s*'([\w-]+)'|\binvalid\(\s*'([\w-]+)'|new DomainError\(\s*'([\w-]+)'|data:\s*\{\s*code:\s*'([\w-]+)')/g

export function extractUsages(file: SourceFile): Usage[] {
  const usages: Usage[] = []
  const add = (key: string, kind: Usage['kind'], index: number) =>
    usages.push({ file: file.path, line: lineOf(file.text, index), key, kind })

  for (const match of file.text.matchAll(STATIC_CALL)) add(match[2]!, 'static', match.index)
  for (const match of file.text.matchAll(DYNAMIC_CALL)) {
    const key = match[1]!
    add(key, key.includes('${') ? 'dynamic' : 'static', match.index)
  }
  for (const match of file.text.matchAll(KEY_PROPERTY)) add(match[1]!, 'property', match.index)
  // Error codes only come from server and shared code.
  if (/\/(server|shared)\//.test(file.path)) {
    for (const match of file.text.matchAll(ERROR_CODE)) {
      const code = match.slice(1).find(Boolean)!
      add(`errors.${code}`, 'error', match.index)
    }
  }
  return usages
}

/** `knowledge.type.${value}` → /^knowledge\.type\..+$/ */
export function patternToRegExp(pattern: string): RegExp {
  const parts = pattern.split(/\$\{[^}]*\}/)
  return new RegExp(
    `^${parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`,
  )
}

/** Compiles a message like vue-i18n does; returns the first syntax error, if any. */
export function compileError(message: string): string | null {
  let failure: string | null = null
  baseCompile(message, {
    location: false,
    onError: (error) => {
      failure ??= error.message
    },
  })
  return failure
}

/** Placeholders (`{name}`, `{0}`) and linked messages (`@:key`) of a text, sorted. */
export function placeholdersOf(message: string): string[] {
  const found = new Set<string>()
  // Literals like `{'@'}` are escapes, not placeholders.
  for (const match of message.matchAll(/\{\s*([\w.]+)\s*\}/g)) found.add(`{${match[1]}}`)
  for (const match of message.matchAll(/@(?:\.\w+)?:\(?([\w.-]+)\)?/g)) found.add(`@:${match[1]}`)
  return [...found].sort()
}

/** Number of plural forms (`a | b | c` → 3); `|` inside `{'|'}` does not count. */
export function pluralForms(message: string): number {
  return message.replace(/\{'[^']*'\}/g, '').split('|').length
}

/**
 * Compares a translation (e.g. en.json) with the German base file of the same
 * layer: same keys, the same placeholders and plural forms in every text, and
 * every text compiles. German is the reference – the code is checked against it.
 */
export function compareLocales(base: MessageFile, translation: MessageFile): string[] {
  const errors: string[] = []
  const baseKeys = flattenMessages(base.messages)
  const translated = flattenMessages(translation.messages)
  for (const [key, value] of baseKeys) {
    if (!translated.has(key)) {
      errors.push(`${translation.path}: missing translation "${key}"`)
      continue
    }
    const text = translated.get(key)
    if (typeof text !== 'string' || (text.trim() === '' && String(value).trim() !== '')) {
      errors.push(`${translation.path}: "${key}" must be a non-empty string`)
      continue
    }
    const failure = compileError(text)
    if (failure) errors.push(`${translation.path}: "${key}" does not compile (${failure}): ${text}`)
    if (typeof value !== 'string') continue
    const expected = placeholdersOf(value).join(' ')
    const actual = placeholdersOf(text).join(' ')
    if (expected !== actual) {
      errors.push(
        `${translation.path}: "${key}" has placeholders [${actual}], expected [${expected}]`,
      )
    }
    if (pluralForms(value) !== pluralForms(text)) {
      errors.push(
        `${translation.path}: "${key}" has ${pluralForms(text)} plural form(s), expected ${pluralForms(value)}`,
      )
    }
  }
  for (const key of translated.keys()) {
    if (!baseKeys.has(key)) errors.push(`${translation.path}: "${key}" is not in ${base.path}`)
  }
  return errors
}

export function checkI18n(sources: SourceFile[], messageFiles: MessageFile[]): CheckResult {
  const errors: string[] = []
  const keys = new Map<string, { value: unknown; file: string }>()

  for (const file of messageFiles) {
    for (const [key, value] of flattenMessages(file.messages)) {
      const existing = keys.get(key)
      if (existing) {
        errors.push(`${file.path}: "${key}" is already defined in ${existing.file}`)
        continue
      }
      keys.set(key, { value, file: file.path })
      if (typeof value !== 'string') {
        errors.push(`${file.path}: "${key}" must be a string`)
        continue
      }
      const failure = compileError(value)
      if (failure) errors.push(`${file.path}: "${key}" does not compile (${failure}): ${value}`)
    }
  }

  const namespaces = new Set([...keys.keys()].map((key) => key.split('.')[0]!))
  const allKeys = [...keys.keys()]
  const used = new Set<string>()
  let usageCount = 0

  for (const usage of sources.flatMap(extractUsages)) {
    const where = `${usage.file}:${usage.line}`
    // `labelKey: 'x.y'` is only a translation key if it starts with a known namespace.
    if (usage.kind === 'property' && !namespaces.has(usage.key.split('.')[0]!)) continue
    usageCount++
    if (usage.kind === 'dynamic') {
      const regexp = patternToRegExp(usage.key)
      const matches = allKeys.filter((key) => regexp.test(key))
      if (matches.length === 0) errors.push(`${where}: no key matches \`${usage.key}\``)
      for (const key of matches) used.add(key)
      continue
    }
    // A key may also point to a group (e.g. `tm('x.features')`).
    const group = allKeys.filter((key) => key.startsWith(`${usage.key}.`))
    if (keys.has(usage.key)) {
      used.add(usage.key)
    } else if (group.length > 0) {
      for (const key of group) used.add(key)
    } else if (usage.kind === 'error') {
      errors.push(`${where}: error code without text "${usage.key}"`)
    } else {
      errors.push(`${where}: missing key "${usage.key}"`)
    }
  }

  return {
    errors,
    unused: allKeys.filter((key) => !used.has(key)).sort(),
    keyCount: keys.size,
    usageCount,
  }
}
