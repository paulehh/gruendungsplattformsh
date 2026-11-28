import { describe, expect, it } from 'vitest'
import {
  checkI18n,
  compileError,
  extractUsages,
  patternToRegExp,
} from '../../scripts/lib/i18n-check'

const messages = [
  {
    path: 'layers/demo/i18n/locales/de.json',
    messages: {
      demo: {
        title: 'Titel',
        greeting: 'Hallo {name}',
        type: { article: 'Artikel', link: 'Link' },
        features: { 1: 'Eins', 2: 'Zwei' },
      },
      errors: { demo_not_found: 'Nicht gefunden.' },
    },
  },
]

const vue = (text: string) => ({ path: 'layers/demo/app/pages/demo.vue', text })
const server = (text: string) => ({ path: 'layers/demo/server/services/demo.ts', text })

describe('extractUsages', () => {
  it('finds static, dynamic and property keys but ignores look-alikes', () => {
    const usages = extractUsages(
      vue(`t('demo.title') $t("demo.greeting", { name }) t(\`demo.type.\${value}\`)
        labelKey: 'demo.title'  emit('saved')  set('x.y')  i18n.t('demo.title')`),
    )
    expect(usages.map((usage) => [usage.kind, usage.key])).toEqual([
      ['static', 'demo.title'],
      ['static', 'demo.greeting'],
      ['static', 'demo.title'],
      ['dynamic', 'demo.type.${value}'],
      ['property', 'demo.title'],
    ])
  })

  it('reads error codes only from server and shared code', () => {
    const code = `throw notFound('demo_not_found'); throw conflict('demo_conflict', x); new DomainError('demo_gone', 410)`
    expect(extractUsages(server(code)).map((usage) => usage.key)).toEqual([
      'errors.demo_not_found',
      'errors.demo_conflict',
      'errors.demo_gone',
    ])
    expect(extractUsages(vue(code))).toEqual([])
  })
})

describe('patternToRegExp', () => {
  it('turns template literals into anchored patterns', () => {
    const regexp = patternToRegExp('demo.type.${value}')
    expect(regexp.test('demo.type.article')).toBe(true)
    expect(regexp.test('demo.typeX')).toBe(false)
    expect(regexp.test('other.demo.type.article')).toBe(false)
  })
})

describe('compileError', () => {
  it('accepts placeholders and plurals, rejects a bare @', () => {
    expect(compileError('Hallo {name}')).toBeNull()
    expect(compileError('Keine Einträge | Ein Eintrag | {n} Einträge')).toBeNull()
    expect(compileError("E-Mail: info{'@'}example.org")).toBeNull()
    expect(compileError('E-Mail: info@example.org')).not.toBeNull()
  })
})

describe('checkI18n', () => {
  it('passes for known keys, matching patterns and groups', () => {
    const result = checkI18n(
      [
        vue(`t('demo.title') t(\`demo.type.\${kind}\`) tm('demo.features') labelKey: 'route.path'`),
        server(`throw notFound('demo_not_found')`),
      ],
      messages,
    )
    expect(result.errors).toEqual([])
    expect(result.unused).toEqual(['demo.greeting'])
  })

  it('reports missing keys, unmatched patterns and error codes without text', () => {
    const result = checkI18n(
      [
        vue(`t('demo.titel')\nt(\`demo.kind.\${kind}\`)\nlabelKey: 'demo.missing'`),
        server(`throw invalid('demo_invalid')`),
      ],
      messages,
    )
    expect(result.errors).toEqual([
      'layers/demo/app/pages/demo.vue:1: missing key "demo.titel"',
      'layers/demo/app/pages/demo.vue:2: no key matches `demo.kind.${kind}`',
      'layers/demo/app/pages/demo.vue:3: missing key "demo.missing"',
      'layers/demo/server/services/demo.ts:1: error code without text "errors.demo_invalid"',
    ])
  })

  it('reports duplicate keys across layers and texts that do not compile', () => {
    const result = checkI18n(
      [],
      [
        ...messages,
        {
          path: 'layers/other/i18n/locales/de.json',
          messages: { demo: { title: 'Doppelt', mail: 'kontakt@example.org' } },
        },
      ],
    )
    expect(result.errors).toHaveLength(2)
    expect(result.errors[0]).toContain('"demo.title" is already defined')
    expect(result.errors[1]).toContain('"demo.mail" does not compile')
  })
})
