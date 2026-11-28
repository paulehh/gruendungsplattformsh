import { describe, expect, it } from 'vitest'
import type { AiSuggestionRequest } from '../../shared/ai'
import { extractJson, parseSuggestionOutput } from '../../shared/ai-output'

const request: AiSuggestionRequest = {
  teamId: 't',
  teamName: 'SolarSense',
  dimensions: [
    {
      dimensionId: 'dim-customer',
      key: 'customer',
      name: 'Kund:innen',
      currentLevel: 3,
      nextLevel: { level: 4, title: 'Problem bestätigt', description: '', criteria: [] },
      selfRationale: '',
      externalRationale: '',
    },
  ],
}
const sources = new Map([
  [1, { articleId: 'a1', slug: 'interviews', title: 'Kundeninterviews führen' }],
])
const wrap = (suggestions: unknown[]) => JSON.stringify({ suggestions })

describe('AI suggestion output', () => {
  it('extracts JSON from prose and code fences', () => {
    expect(extractJson('Hier ist das Ergebnis:\n```json\n{"suggestions":[]}\n```')).toEqual({
      suggestions: [],
    })
    expect(() => extractJson('kein json')).toThrow()
  })

  it('maps valid suggestions to dimension, target level and sources', () => {
    const result = parseSuggestionOutput(
      wrap([
        {
          dimensionKey: 'customer',
          title: 'Interviews auswerten',
          description: 'Leitfaden nutzen.',
          sourceIds: [1],
        },
      ]),
      request,
      sources,
    )
    expect(result).toEqual([
      {
        dimensionId: 'dim-customer',
        targetLevel: 4,
        title: 'Interviews auswerten',
        description: 'Leitfaden nutzen.',
        sources: [sources.get(1)],
      },
    ])
  })

  it('drops what the model invents: unknown dimensions, unknown or missing sources', () => {
    const result = parseSuggestionOutput(
      wrap([
        { dimensionKey: 'marketing', title: 'Erfundene Dimension', sourceIds: [1] },
        { dimensionKey: 'customer', title: 'Erfundene Quelle', sourceIds: [7] },
        { dimensionKey: 'customer', title: 'Ohne Quelle', sourceIds: [] },
      ]),
      request,
      sources,
    )
    expect(result).toEqual([])
  })

  it('keeps at most two suggestions per dimension', () => {
    const many = [1, 2, 3, 4].map((n) => ({
      dimensionKey: 'customer',
      title: `Maßnahme ${n}`,
      sourceIds: [1],
    }))
    expect(parseSuggestionOutput(wrap(many), request, sources)).toHaveLength(2)
  })

  it('rejects output that does not match the expected shape', () => {
    expect(() => parseSuggestionOutput('{"foo": 1}', request, sources)).toThrow()
  })
})
