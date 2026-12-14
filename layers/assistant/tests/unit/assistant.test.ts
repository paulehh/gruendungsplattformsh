import { describe, expect, it } from 'vitest'
import type { ContextItem } from '../../shared/data-policy'
import {
  classesOf,
  defaultMatrix,
  filterContext,
  resolveMatrix,
  waivesConsent,
} from '../../shared/data-policy'
import type { EscalationInput } from '../../shared/escalation'
import { detectEscalation } from '../../shared/escalation'
import { createMockProvider } from '../../server/providers/mock'

const TEAM = 'team-1'
const knowledge: ContextItem = {
  dataClass: 'knowledge',
  ref: { type: 'knowledge_article', id: 'a1' },
  title: 'Kundeninterviews führen',
  text: 'Offene Fragen stellen. Nicht pitchen. Notizen direkt festhalten.',
}
const readiness: ContextItem = {
  dataClass: 'team_internal',
  teamId: TEAM,
  area: 'readiness',
  ref: { type: 'readiness_level', id: 'r1:customer' },
  title: 'Reifegrad Kund:innen',
  text: 'Stufe 3',
}
const tasks: ContextItem = {
  ...readiness,
  area: 'tasks',
  ref: { type: 'task', id: 't1' },
  title: 'Offene Aufgabe',
  text: 'Interviews',
}

describe('data class matrix', () => {
  it('lets external providers see only the knowledge base by default', () => {
    expect(defaultMatrix({ external: true })).toEqual({
      knowledge: true,
      team_internal: false,
      personal: false,
      financial: false,
      ip_confidential: false,
    })
    expect(Object.values(defaultMatrix({ external: false })).every(Boolean)).toBe(true)
  })

  it('applies stored overrides only for the matching provider and known classes', () => {
    const matrix = resolveMatrix({ id: 'mistral', external: true }, [
      { providerId: 'mistral', dataClass: 'team_internal', allowed: true },
      { providerId: 'anthropic', dataClass: 'financial', allowed: true },
      { providerId: 'mistral', dataClass: 'nonsense', allowed: true },
      { providerId: 'mistral', dataClass: 'knowledge', allowed: false },
    ])
    expect(matrix).toEqual({
      knowledge: false,
      team_internal: true,
      personal: false,
      financial: false,
      ip_confidential: false,
    })
  })
})

describe('context filter', () => {
  const open = defaultMatrix({ external: false })
  const consentAll = { [TEAM]: { readiness: true, tasks: true } }

  it('passes everything when matrix and opt-in allow it', () => {
    const result = filterContext([knowledge, readiness, tasks], open, consentAll)
    expect(result.allowed).toHaveLength(3)
    expect(result.blocked).toHaveLength(0)
  })

  it('withholds team data from external providers even with opt-in', () => {
    const result = filterContext(
      [knowledge, readiness],
      defaultMatrix({ external: true }),
      consentAll,
    )
    expect(result.allowed).toEqual([knowledge])
    expect(result.blocked).toEqual([{ item: readiness, reason: 'matrix' }])
  })

  it('treats team data as opt-in per area', () => {
    const none = filterContext([knowledge, readiness, tasks], open, {})
    expect(none.allowed).toEqual([knowledge])
    expect(none.blocked.map((entry) => entry.reason)).toEqual(['consent', 'consent'])

    const partial = filterContext([readiness, tasks], open, {
      [TEAM]: { readiness: true, tasks: false },
    })
    expect(partial.allowed).toEqual([readiness])

    // Another team's opt-in does not count.
    const other = filterContext([readiness], open, { 'team-2': { readiness: true } })
    expect(other.allowed).toHaveLength(0)
  })

  it('lets the advisory team use a local model without the opt-in, never an external one (O4)', () => {
    expect(waivesConsent({ external: false }, 'advisor')).toBe(true)
    expect(waivesConsent({ external: false }, 'admin')).toBe(true)
    expect(waivesConsent({ external: false }, 'founder')).toBe(false)
    expect(waivesConsent({ external: true }, 'advisor')).toBe(false)

    const waived = filterContext([knowledge, readiness, tasks], open, {}, { waiveConsent: true })
    expect(waived.allowed).toEqual([knowledge, readiness, tasks])
    expect(waived.waived).toEqual([readiness, tasks])
    expect(waived.blocked).toHaveLength(0)

    // The organization's matrix still applies.
    const matrix = { ...open, team_internal: false }
    const limited = filterContext([readiness], matrix, {}, { waiveConsent: true })
    expect(limited.blocked).toEqual([{ item: readiness, reason: 'matrix' }])
    expect(limited.waived).toHaveLength(0)

    // Released areas are not counted as waived.
    expect(filterContext([readiness], open, consentAll, { waiveConsent: true }).waived).toEqual([])
  })

  it('blocks team data that names no area', () => {
    const untagged: ContextItem = { ...readiness, area: undefined }
    expect(filterContext([untagged], open, consentAll).blocked).toHaveLength(1)
  })

  it('reports data classes in a stable order', () => {
    expect(classesOf([readiness, knowledge, tasks])).toEqual(['knowledge', 'team_internal'])
  })
})

describe('escalation detection', () => {
  const base: EscalationInput = {
    message: '',
    previousUserMessages: [],
    sourcesFound: 2,
    previousAnswersWithoutSources: 0,
  }
  const detect = (message: string, patch: Partial<EscalationInput> = {}) =>
    detectEscalation({ ...base, message, ...patch })?.reason ?? null

  it('does not escalate ordinary knowledge questions', () => {
    for (const message of [
      'Wie bereite ich Kundeninterviews vor?',
      'Was gehört in ein Business Model Canvas?',
      'Welche Schutzrechtsarten gibt es?',
      'Danke, das hilft mir weiter.',
    ]) {
      expect(detect(message), message).toBeNull()
    }
  })

  it('recognizes legal and tax questions', () => {
    expect(detect('Müssen wir im ersten Jahr schon Umsatzsteuer abführen?')).toBe('legal_tax')
    expect(detect('Hafte ich privat, wenn die UG scheitert?')).toBe('legal_tax')
    expect(detect('Kannst du unseren Gesellschaftsvertrag prüfen?')).toBe('legal_tax')
  })

  it('recognizes IP strategy and funding decisions', () => {
    expect(detect('Sollen wir unser Messverfahren als Patent anmelden?')).toBe('ip_strategy')
    expect(detect('Dürfen wir vor der Anmeldung veröffentlichen?')).toBe('ip_strategy')
    expect(detect('Ein Investor bietet 100.000 Euro für 20 Prozent – sollen wir annehmen?')).toBe(
      'funding_decision',
    )
    expect(detect('Wie bewerten wir das Term Sheet?')).toBe('funding_decision')
  })

  it('recognizes distress and explicit requests for a person', () => {
    expect(detect('Ich bin völlig überfordert und weiß nicht mehr weiter.')).toBe('distress')
    expect(detect('Es gibt Streit im Team über die Anteile.')).toBe('distress')
    expect(detect('Ich möchte bitte mit einer Beraterin sprechen.')).toBe('explicit_request')
    expect(detect('Können wir einen Beratungstermin vereinbaren?')).toBe('explicit_request')
  })

  it('escalates dissatisfaction only when it repeats', () => {
    expect(detect('Das hilft mir nicht.')).toBeNull()
    expect(detect('Das hilft mir nicht.', { previousUserMessages: ['Das stimmt nicht.'] })).toBe(
      'dissatisfaction',
    )
  })

  it('escalates missing sources on the second time, not the first', () => {
    const question = 'Wie beantrage ich eine Ausfuhrgenehmigung für Sensoren?'
    expect(detect(question, { sourcesFound: 0 })).toBeNull()
    expect(detect(question, { sourcesFound: 0, previousAnswersWithoutSources: 1 })).toBe(
      'no_sources',
    )
    expect(detect('ok', { sourcesFound: 0, previousAnswersWithoutSources: 3 })).toBeNull()
  })
})

describe('mock provider', () => {
  const provider = createMockProvider()

  it('never leaves the application and needs no key', () => {
    expect(provider.info).toMatchObject({ id: 'mock', external: false, configured: true })
  })

  it('answers from the given sources and cites them', async () => {
    const response = await provider.generate({
      system: 's',
      messages: [{ role: 'user', content: 'Frage' }],
      hint: {
        kind: 'chat',
        sources: [{ title: knowledge.title, excerpt: knowledge.text }],
        teamFacts: [],
      },
    })
    expect(response.text).toContain('Kundeninterviews führen')
    expect(response.text).toContain('[1]')
    expect(response.refused).toBe(false)
  })

  it('orders released team data into a briefing', async () => {
    const response = await provider.generate({
      system: 's',
      messages: [{ role: 'user', content: 'x' }],
      hint: {
        kind: 'briefing',
        items: [
          { section: 'profile', title: 'Profil', text: 'Phase: Prototyp' },
          { section: 'tasks', title: 'Offene Aufgabe', text: 'Feldtest auswerten' },
          {
            section: 'advisory',
            title: 'Gesprächsanfrage vom 2026-11-20 (offen)',
            text: 'Finanzierung und Förderung',
          },
        ],
      },
    })
    expect(response.text.split('\n').filter((line) => line.startsWith('## '))).toEqual([
      '## Stand des Vorhabens',
      '## Offene Punkte',
      '## Vorschläge für das Gespräch',
    ])
    expect(response.text).toContain('Phase: Prototyp')
    expect(response.text).toContain('Zum Reifegrad liegen keine freigegebenen Daten vor.')
    expect(response.text).toContain('Wie steht es um „Feldtest auswerten“?')
    expect(response.text).toContain('Offene Anfrage besprechen: Finanzierung und Förderung')
  })

  it('answers in the language of the request (M7)', async () => {
    const chat = await provider.generate({
      system: 's',
      locale: 'en',
      messages: [{ role: 'user', content: 'Question' }],
      hint: {
        kind: 'chat',
        sources: [{ title: knowledge.title, excerpt: knowledge.text }],
        teamFacts: [],
      },
    })
    expect(chat.text).toContain('Here is what I found in the knowledge base:')
    // Sources stay as they were written.
    expect(chat.text).toContain('Kundeninterviews führen')
    const briefing = await provider.generate({
      system: 's',
      locale: 'en',
      messages: [{ role: 'user', content: 'x' }],
      hint: { kind: 'briefing', items: [] },
    })
    expect(briefing.text).toContain('## Where the project stands')
    expect(briefing.text).not.toContain('Stand des Vorhabens')
  })

  it('says so when there are no sources', async () => {
    const response = await provider.generate({
      system: 's',
      messages: [{ role: 'user', content: 'Frage' }],
      hint: { kind: 'chat', sources: [], teamFacts: [] },
    })
    expect(response.text).toContain('keine passende Quelle')
  })

  it('returns suggestions as JSON, only where a source exists', async () => {
    const response = await provider.generate({
      system: 's',
      messages: [{ role: 'user', content: 'x' }],
      hint: {
        kind: 'suggestions',
        items: [
          {
            dimensionKey: 'customer',
            teamName: 'T',
            nextLevel: 4,
            nextTitle: 'Problem bestätigt',
            articles: [{ index: 1, title: 'A' }],
          },
          {
            dimensionKey: 'team',
            teamName: 'T',
            nextLevel: 3,
            nextTitle: 'Kernteam',
            articles: [],
          },
        ],
      },
    })
    const parsed = JSON.parse(response.text) as {
      suggestions: Array<{ dimensionKey: string; sourceIds: number[] }>
    }
    expect(parsed.suggestions).toHaveLength(1)
    expect(parsed.suggestions[0]).toMatchObject({ dimensionKey: 'customer', sourceIds: [1] })
  })
})
