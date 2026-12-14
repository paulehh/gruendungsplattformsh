import { fill } from '../../core/shared/text'
import type {
  AssessmentDto,
  ModelDimensionDto,
  ModelDto,
  RatingDto,
  RoundDto,
  SuggestionSource,
} from './types'
import { MAX_LEVEL } from './types'

/**
 * Pure readiness logic: comparison of self and external assessment,
 * deviations, history and rule-based suggestions. No I/O – used by server and
 * client alike and covered by unit tests.
 */

/** From this difference (in levels) on, a deviation counts as "major". */
export const MAJOR_DEVIATION = 2

export type Deviation = 'aligned' | 'minor' | 'major' | 'incomplete'
/** Who rated higher. */
export type DeviationDirection = 'self_higher' | 'external_higher' | 'equal' | null

export interface DimensionComparison {
  dimensionId: string
  key: string
  name: string
  shortName: string
  self: number | null
  external: number | null
  /** self − external; `null` if one side is missing. */
  delta: number | null
  deviation: Deviation
  direction: DeviationDirection
  selfRationale: string
  externalRationale: string
  selfEvidence: string
  externalEvidence: string
}

export interface ComparisonSummary {
  rows: DimensionComparison[]
  selfAverage: number | null
  externalAverage: number | null
  majorCount: number
  minorCount: number
  alignedCount: number
  /** Both sides have rated every dimension. */
  complete: boolean
}

export function classifyDeviation(self: number | null, external: number | null): Deviation {
  if (self === null || external === null) return 'incomplete'
  const distance = Math.abs(self - external)
  if (distance === 0) return 'aligned'
  return distance >= MAJOR_DEVIATION ? 'major' : 'minor'
}

function ratingMap(ratings: readonly RatingDto[] | undefined): Map<string, RatingDto> {
  return new Map((ratings ?? []).map((rating) => [rating.dimensionId, rating]))
}

export function average(values: ReadonlyArray<number | null>): number | null {
  const present = values.filter((value): value is number => value !== null)
  if (present.length === 0) return null
  return Math.round((present.reduce((sum, value) => sum + value, 0) / present.length) * 10) / 10
}

/** Compares two assessments dimension by dimension. Only pass ratings the viewer may see. */
export function compareAssessments(
  dimensions: readonly ModelDimensionDto[],
  selfRatings: readonly RatingDto[] | undefined,
  externalRatings: readonly RatingDto[] | undefined,
): ComparisonSummary {
  const selfByDimension = ratingMap(selfRatings)
  const externalByDimension = ratingMap(externalRatings)

  const rows = dimensions.map((dimension): DimensionComparison => {
    const selfRating = selfByDimension.get(dimension.id)
    const externalRating = externalByDimension.get(dimension.id)
    const self = selfRating?.level ?? null
    const external = externalRating?.level ?? null
    const delta = self !== null && external !== null ? self - external : null
    return {
      dimensionId: dimension.id,
      key: dimension.key,
      name: dimension.name,
      shortName: dimension.shortName,
      self,
      external,
      delta,
      deviation: classifyDeviation(self, external),
      direction:
        delta === null ? null : delta > 0 ? 'self_higher' : delta < 0 ? 'external_higher' : 'equal',
      selfRationale: selfRating?.rationale ?? '',
      externalRationale: externalRating?.rationale ?? '',
      selfEvidence: selfRating?.evidence ?? '',
      externalEvidence: externalRating?.evidence ?? '',
    }
  })

  return {
    rows,
    selfAverage: average(rows.map((row) => row.self)),
    externalAverage: average(rows.map((row) => row.external)),
    majorCount: rows.filter((row) => row.deviation === 'major').length,
    minorCount: rows.filter((row) => row.deviation === 'minor').length,
    alignedCount: rows.filter((row) => row.deviation === 'aligned').length,
    complete: rows.length > 0 && rows.every((row) => row.deviation !== 'incomplete'),
  }
}

// --- Visibility ------------------------------------------------------------------

/** Which side is looking: the founding team or the advisory team (advisors and admins). */
export type ViewerSide = 'team' | 'advisory'

/**
 * May this side see the CONTENT (levels, rationales) of an assessment?
 * - Own side: always (drafts are shared within the side).
 * - Advisory team sees the self-assessment once it is submitted.
 * - The team sees the external assessment once it is submitted AND the team
 *   has submitted its own (or the round is closed) – so the self-assessment
 *   stays unbiased.
 */
export function canSeeAssessment(
  viewer: ViewerSide,
  kind: 'self' | 'external',
  state: { status: 'draft' | 'submitted'; counterpartSubmitted: boolean; roundClosed: boolean },
): boolean {
  const ownSide = (viewer === 'team') === (kind === 'self')
  if (ownSide) return true
  if (state.status !== 'submitted') return false
  if (viewer === 'advisory') return true
  return state.counterpartSubmitted || state.roundClosed
}

// --- Validation ------------------------------------------------------------------

export type RatingIssue = 'level_missing' | 'rationale_missing'

/** Minimum length of a rationale – a level without a reason is not an assessment. */
export const MIN_RATIONALE_LENGTH = 10

/** Issues that block submitting an assessment, per dimension id. */
export function validateForSubmit(
  dimensions: readonly ModelDimensionDto[],
  ratings: readonly RatingDto[],
): Record<string, RatingIssue[]> {
  const byDimension = ratingMap(ratings)
  const issues: Record<string, RatingIssue[]> = {}
  for (const dimension of dimensions) {
    const rating = byDimension.get(dimension.id)
    const found: RatingIssue[] = []
    if (!rating || rating.level === null) found.push('level_missing')
    if (!rating || rating.rationale.trim().length < MIN_RATIONALE_LENGTH)
      found.push('rationale_missing')
    if (found.length > 0) issues[dimension.id] = found
  }
  return issues
}

export function countRated(
  dimensions: readonly ModelDimensionDto[],
  ratings: readonly RatingDto[],
): number {
  const byDimension = ratingMap(ratings)
  return dimensions.filter((dimension) => (byDimension.get(dimension.id)?.level ?? null) !== null)
    .length
}

// --- Authoritative levels ----------------------------------------------------------

export interface EffectiveLevel {
  dimensionId: string
  level: number | null
  /** Which assessment the level was taken from. */
  basis: 'external' | 'self' | null
}

/** Only submitted assessments whose content is visible count. */
function usable(assessment: AssessmentDto | null | undefined): assessment is AssessmentDto {
  return Boolean(assessment && assessment.status === 'submitted' && assessment.visible)
}

/**
 * The level that planning builds on: the advisory team's external assessment
 * where it exists, otherwise the team's self-assessment.
 */
export function effectiveLevels(
  dimensions: readonly ModelDimensionDto[],
  self: AssessmentDto | null | undefined,
  external: AssessmentDto | null | undefined,
): EffectiveLevel[] {
  const selfByDimension = usable(self) ? ratingMap(self.ratings) : new Map<string, RatingDto>()
  const externalByDimension = usable(external)
    ? ratingMap(external.ratings)
    : new Map<string, RatingDto>()
  return dimensions.map((dimension) => {
    const externalLevel = externalByDimension.get(dimension.id)?.level ?? null
    if (externalLevel !== null)
      return { dimensionId: dimension.id, level: externalLevel, basis: 'external' }
    const selfLevel = selfByDimension.get(dimension.id)?.level ?? null
    if (selfLevel !== null) return { dimensionId: dimension.id, level: selfLevel, basis: 'self' }
    return { dimensionId: dimension.id, level: null, basis: null }
  })
}

// --- Suggestions for the next level --------------------------------------------------

export interface SuggestionDraft {
  dimensionId: string
  targetLevel: number
  source: SuggestionSource
  title: string
  description: string
}

/**
 * Rule-based suggestions: every criterion of the NEXT level of a dimension is
 * a concrete thing to work on. Dimensions without a level or already at the
 * top produce nothing. The description follows `descriptionTemplate`
 * (`readiness.suggestions.ruleDescription` in the organization's default
 * language) with the placeholders dimension, level, title and description.
 */
export function ruleBasedSuggestions(
  model: ModelDto,
  levels: readonly EffectiveLevel[],
  descriptionTemplate: string,
): SuggestionDraft[] {
  const levelByDimension = new Map(levels.map((entry) => [entry.dimensionId, entry.level]))
  const drafts: SuggestionDraft[] = []
  for (const dimension of model.dimensions) {
    const current = levelByDimension.get(dimension.id) ?? null
    if (current === null || current >= MAX_LEVEL) continue
    const next = dimension.levels.find((entry) => entry.level === current + 1)
    if (!next) continue
    for (const criterion of next.criteria) {
      drafts.push({
        dimensionId: dimension.id,
        targetLevel: next.level,
        source: 'rule',
        title: criterion,
        description: fill(descriptionTemplate, {
          dimension: dimension.name,
          level: next.level,
          title: next.title,
          description: next.description,
        }),
      })
    }
  }
  return drafts
}

/** Normalized title for duplicate detection when suggestions are generated again. */
export function suggestionKey(dimensionId: string, targetLevel: number, title: string): string {
  return `${dimensionId}:${targetLevel}:${title.trim().toLowerCase().replace(/\s+/g, ' ')}`
}

// --- History ---------------------------------------------------------------------

export interface HistoryPoint {
  roundId: string
  title: string
  date: string
  self: number | null
  external: number | null
}
export interface DimensionHistory {
  dimensionId: string
  key: string
  name: string
  shortName: string
  points: HistoryPoint[]
}

/** Level per dimension over all rounds, oldest first. Unsubmitted or hidden assessments are gaps. */
export function buildHistory(
  dimensions: readonly ModelDimensionDto[],
  rounds: readonly RoundDto[],
): DimensionHistory[] {
  const chronological = [...rounds].sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  return dimensions.map((dimension) => ({
    dimensionId: dimension.id,
    key: dimension.key,
    name: dimension.name,
    shortName: dimension.shortName,
    points: chronological.map((round) => {
      const self = usable(round.self) ? ratingMap(round.self.ratings).get(dimension.id) : undefined
      const external = usable(round.external)
        ? ratingMap(round.external.ratings).get(dimension.id)
        : undefined
      return {
        roundId: round.id,
        title: round.title,
        date: round.closedAt ?? round.startedAt,
        self: self?.level ?? null,
        external: external?.level ?? null,
      }
    }),
  }))
}

// --- Round state -------------------------------------------------------------------

export type NextStep =
  | 'start_self'
  | 'continue_self'
  | 'wait_for_external'
  | 'start_external'
  | 'continue_external'
  | 'wait_for_self'
  | 'start_new_round'

/**
 * What the given side should do next – drives the call to action. A round is
 * closed automatically once both assessments are submitted, so a closed
 * latest round means "everything is compared, a new round may begin".
 */
export function nextStep(latest: RoundDto | null | undefined, side: 'team' | 'advisory'): NextStep {
  if (!latest) return side === 'team' ? 'start_self' : 'start_external'
  if (latest.status === 'closed') return 'start_new_round'
  const own = side === 'team' ? latest.self : latest.external
  if (!own) return side === 'team' ? 'start_self' : 'start_external'
  if (own.status === 'draft') return side === 'team' ? 'continue_self' : 'continue_external'
  return side === 'team' ? 'wait_for_external' : 'wait_for_self'
}
