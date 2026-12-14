import { describe, expect, it } from 'vitest'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { DEFAULT_DIMENSIONS } from '../../shared/default-model'
import {
  buildHistory,
  canSeeAssessment,
  classifyDeviation,
  compareAssessments,
  countRated,
  effectiveLevels,
  nextStep,
  ruleBasedSuggestions,
  suggestionKey,
  validateForSubmit,
} from '../../shared/logic'
import type { AssessmentDto, ModelDto, RatingDto, RoundDto } from '../../shared/types'
import { MAX_LEVEL } from '../../shared/types'

const model: ModelDto = {
  id: 'model',
  name: 'Test',
  description: '',
  dimensions: DEFAULT_DIMENSIONS.map((dimension, position) => ({
    id: `dim-${dimension.key}`,
    key: dimension.key,
    name: dimension.name,
    shortName: dimension.shortName,
    description: dimension.description,
    position,
    levels: dimension.levels.map((level, index) => ({ level: index + 1, ...level })),
  })),
}
const dims = model.dimensions

function ratings(
  levels: Array<number | null>,
  rationale = 'Ausreichend lange Begründung.',
): RatingDto[] {
  return dims.map((dimension, index) => ({
    dimensionId: dimension.id,
    level: levels[index] ?? null,
    rationale,
    evidence: '',
  }))
}

function assessment(
  kind: 'self' | 'external',
  levels: Array<number | null>,
  patch: Partial<AssessmentDto> = {},
): AssessmentDto {
  return {
    id: `${kind}-1`,
    roundId: 'round-1',
    teamId: 'team-1',
    kind,
    status: 'submitted',
    assessorName: null,
    submittedAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
    ratings: ratings(levels),
    visible: true,
    ...patch,
  }
}

function round(patch: Partial<RoundDto>): RoundDto {
  return {
    id: 'round-1',
    teamId: 'team-1',
    title: 'Bewertungsrunde 1',
    status: 'open',
    startedAt: '2026-01-01T10:00:00.000Z',
    closedAt: null,
    self: null,
    external: null,
    ...patch,
  }
}

describe('default model', () => {
  it('has six dimensions with nine levels and criteria on every level', () => {
    expect(DEFAULT_DIMENSIONS.map((dimension) => dimension.key)).toEqual([
      'customer',
      'technology',
      'business_model',
      'ip',
      'team',
      'funding',
    ])
    for (const dimension of DEFAULT_DIMENSIONS) {
      expect(dimension.levels, dimension.key).toHaveLength(MAX_LEVEL)
      expect(dimension.shortName.length, dimension.key).toBeLessThanOrEqual(24)
      for (const level of dimension.levels) {
        expect(level.title.length).toBeGreaterThan(0)
        expect(level.criteria.length, `${dimension.key}: ${level.title}`).toBeGreaterThanOrEqual(2)
      }
    }
  })
})

describe('deviations between self and external assessment', () => {
  it('classifies by distance in levels', () => {
    expect(classifyDeviation(4, 4)).toBe('aligned')
    expect(classifyDeviation(4, 5)).toBe('minor')
    expect(classifyDeviation(5, 3)).toBe('major')
    expect(classifyDeviation(1, 9)).toBe('major')
    expect(classifyDeviation(null, 3)).toBe('incomplete')
    expect(classifyDeviation(3, null)).toBe('incomplete')
  })

  it('compares dimension by dimension and summarizes', () => {
    const result = compareAssessments(
      dims,
      ratings([5, 4, 3, 2, 4, 2]),
      ratings([3, 4, 3, 2, 4, 3]),
    )
    expect(result.rows.map((row) => row.deviation)).toEqual([
      'major',
      'aligned',
      'aligned',
      'aligned',
      'aligned',
      'minor',
    ])
    expect(result.rows[0]).toMatchObject({ delta: 2, direction: 'self_higher' })
    expect(result.rows[5]).toMatchObject({ delta: -1, direction: 'external_higher' })
    expect(result).toMatchObject({ majorCount: 1, minorCount: 1, alignedCount: 4, complete: true })
    expect(result.selfAverage).toBe(3.3)
    expect(result.externalAverage).toBe(3.2)
  })

  it('handles a missing side without inventing values', () => {
    const result = compareAssessments(dims, ratings([3, 3, 3, 3, 3, 3]), undefined)
    expect(result.complete).toBe(false)
    expect(result.externalAverage).toBeNull()
    expect(
      result.rows.every(
        (row) => row.deviation === 'incomplete' && row.delta === null && row.direction === null,
      ),
    ).toBe(true)
  })
})

describe('visibility of assessments', () => {
  const draft = { status: 'draft', counterpartSubmitted: false, roundClosed: false } as const
  const submitted = {
    status: 'submitted',
    counterpartSubmitted: false,
    roundClosed: false,
  } as const

  it('always shows a side its own assessment, drafts included', () => {
    expect(canSeeAssessment('team', 'self', draft)).toBe(true)
    expect(canSeeAssessment('advisory', 'external', draft)).toBe(true)
  })

  it('never shows the other side a draft', () => {
    expect(canSeeAssessment('advisory', 'self', draft)).toBe(false)
    expect(canSeeAssessment('team', 'external', draft)).toBe(false)
    expect(canSeeAssessment('team', 'external', { ...draft, roundClosed: true })).toBe(false)
  })

  it('shows the advisory team a submitted self-assessment', () => {
    expect(canSeeAssessment('advisory', 'self', submitted)).toBe(true)
  })

  it('keeps the external assessment from the team until the team has submitted its own', () => {
    expect(canSeeAssessment('team', 'external', submitted)).toBe(false)
    expect(canSeeAssessment('team', 'external', { ...submitted, counterpartSubmitted: true })).toBe(
      true,
    )
    expect(canSeeAssessment('team', 'external', { ...submitted, roundClosed: true })).toBe(true)
  })
})

describe('submitting', () => {
  it('requires a level and a rationale for every dimension', () => {
    expect(validateForSubmit(dims, ratings([1, 2, 3, 4, 5, 6]))).toEqual({})
    const issues = validateForSubmit(dims, [
      ...ratings([1, 2, 3, 4, 5, 6]).slice(0, 4),
      {
        dimensionId: dims[4]!.id,
        level: null,
        rationale: 'Ausreichend lange Begründung.',
        evidence: '',
      },
      { dimensionId: dims[5]!.id, level: 3, rationale: 'kurz', evidence: '' },
    ])
    expect(issues).toEqual({
      [dims[4]!.id]: ['level_missing'],
      [dims[5]!.id]: ['rationale_missing'],
    })
  })

  it('treats dimensions without any rating as missing', () => {
    const issues = validateForSubmit(dims, [])
    expect(Object.keys(issues)).toHaveLength(dims.length)
    expect(issues[dims[0]!.id]).toEqual(['level_missing', 'rationale_missing'])
  })

  it('counts rated dimensions', () => {
    expect(countRated(dims, ratings([1, null, 3, null, null, 2]))).toBe(3)
  })
})

describe('authoritative levels', () => {
  it('prefers the external assessment and falls back to the self-assessment', () => {
    const levels = effectiveLevels(
      dims,
      assessment('self', [5, 5, 5, 5, 5, 5]),
      assessment('external', [3, 4, null, 2, 4, 3]),
    )
    expect(levels.map((entry) => entry.level)).toEqual([3, 4, 5, 2, 4, 3])
    expect(levels.map((entry) => entry.basis)).toEqual([
      'external',
      'external',
      'self',
      'external',
      'external',
      'external',
    ])
  })

  it('ignores drafts and assessments the viewer may not see', () => {
    const draft = assessment('external', [9, 9, 9, 9, 9, 9], { status: 'draft' })
    const hidden = assessment('external', [9, 9, 9, 9, 9, 9], { visible: false, ratings: [] })
    const self = assessment('self', [2, 2, 2, 2, 2, 2])
    expect(
      effectiveLevels(dims, self, draft).every(
        (entry) => entry.level === 2 && entry.basis === 'self',
      ),
    ).toBe(true)
    expect(effectiveLevels(dims, self, hidden).every((entry) => entry.level === 2)).toBe(true)
    expect(
      effectiveLevels(dims, null, null).every(
        (entry) => entry.level === null && entry.basis === null,
      ),
    ).toBe(true)
  })
})

describe('rule-based suggestions for the next level', () => {
  it('turns every criterion of the next level into a suggestion', () => {
    const levels = effectiveLevels(dims, assessment('self', [3, 9, null, 1, 8, 5]), null)
    const drafts = ruleBasedSuggestions(model, levels, de.readiness.suggestions.ruleDescription)
    const customer = drafts.filter((draft) => draft.dimensionId === 'dim-customer')
    expect(customer.map((draft) => draft.title)).toEqual(DEFAULT_DIMENSIONS[0]!.levels[3]!.criteria)
    expect(customer.every((draft) => draft.targetLevel === 4 && draft.source === 'rule')).toBe(true)
    expect(customer[0]!.description).toContain('Stufe 4')
  })

  it('describes the suggestion in the language of the template (M16)', () => {
    const levels = effectiveLevels(dims, assessment('self', [3, 9, null, 1, 8, 5]), null)
    const [first] = ruleBasedSuggestions(model, levels, en.readiness.suggestions.ruleDescription)
    const next = DEFAULT_DIMENSIONS[0]!.levels[3]!
    expect(first!.description).toBe(
      `Kund:innen und Markt: criterion for level 4 ‘${next.title}’. ${next.description}`,
    )
  })

  it('produces nothing for the top level and for unrated dimensions', () => {
    const levels = effectiveLevels(dims, assessment('self', [3, 9, null, 1, 8, 5]), null)
    const drafts = ruleBasedSuggestions(model, levels, de.readiness.suggestions.ruleDescription)
    expect(drafts.some((draft) => draft.dimensionId === 'dim-technology')).toBe(false)
    expect(drafts.some((draft) => draft.dimensionId === 'dim-business_model')).toBe(false)
    expect(drafts.every((draft) => draft.targetLevel <= MAX_LEVEL)).toBe(true)
  })

  it('builds stable keys for duplicate detection', () => {
    expect(suggestionKey('d', 4, '  Mindestens 15   Interviews ')).toBe(
      suggestionKey('d', 4, 'mindestens 15 interviews'),
    )
    expect(suggestionKey('d', 4, 'a')).not.toBe(suggestionKey('d', 5, 'a'))
  })
})

describe('history', () => {
  it('orders rounds chronologically and leaves gaps for missing assessments', () => {
    const rounds: RoundDto[] = [
      round({
        id: 'r2',
        title: 'Runde 2',
        startedAt: '2026-06-01T10:00:00.000Z',
        self: assessment('self', [4, 4, 4, 4, 4, 4]),
      }),
      round({
        id: 'r1',
        title: 'Runde 1',
        status: 'closed',
        closedAt: '2026-02-01T10:00:00.000Z',
        self: assessment('self', [2, 2, 2, 2, 2, 2]),
        external: assessment('external', [1, 2, 2, 2, 2, 2]),
      }),
    ]
    const history = buildHistory(dims, rounds)
    expect(history).toHaveLength(dims.length)
    expect(history[0]!.points.map((point) => point.roundId)).toEqual(['r1', 'r2'])
    expect(history[0]!.points.map((point) => [point.self, point.external])).toEqual([
      [2, 1],
      [4, null],
    ])
  })

  it('does not plot drafts', () => {
    const history = buildHistory(dims, [
      round({ self: assessment('self', [4, 4, 4, 4, 4, 4], { status: 'draft' }) }),
    ])
    expect(history[0]!.points[0]!.self).toBeNull()
  })
})

describe('next step', () => {
  it('guides the founding team', () => {
    expect(nextStep(null, 'team')).toBe('start_self')
    expect(nextStep(round({}), 'team')).toBe('start_self')
    expect(nextStep(round({ self: assessment('self', [], { status: 'draft' }) }), 'team')).toBe(
      'continue_self',
    )
    expect(nextStep(round({ self: assessment('self', [1, 1, 1, 1, 1, 1]) }), 'team')).toBe(
      'wait_for_external',
    )
    expect(nextStep(round({ status: 'closed' }), 'team')).toBe('start_new_round')
  })

  it('guides the advisory team', () => {
    expect(nextStep(null, 'advisory')).toBe('start_external')
    expect(nextStep(round({ self: assessment('self', [1, 1, 1, 1, 1, 1]) }), 'advisory')).toBe(
      'start_external',
    )
    expect(
      nextStep(round({ external: assessment('external', [], { status: 'draft' }) }), 'advisory'),
    ).toBe('continue_external')
    expect(
      nextStep(round({ external: assessment('external', [1, 1, 1, 1, 1, 1]) }), 'advisory'),
    ).toBe('wait_for_self')
    expect(nextStep(round({ status: 'closed' }), 'advisory')).toBe('start_new_round')
  })
})
