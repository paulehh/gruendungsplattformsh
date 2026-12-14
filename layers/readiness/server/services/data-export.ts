import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, eq, inArray, or } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { team } from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { AssessmentDto, RoundDto, SuggestionDto } from '../../shared/types'
import {
  readinessAssessment,
  readinessDimension,
  readinessRating,
  readinessRound,
  readinessSuggestion,
} from '../db/schema'
import { getTeamReadiness } from './rounds'
import { listSuggestions } from './suggestions'

/**
 * What the readiness module contributes to the subject access and the team
 * package (ADR 0021): rounds, ratings per dimension and suggestions. The
 * team package uses the same visibility rules as the comparison page. Texts
 * in the language of the caller (M7); the model's dimension names are
 * contents of the organization and stay as they are.
 */
const messages = localized({ de, en })
type Texts = ReturnType<typeof messages>['readiness']

const iso = (value: Date | null) => value?.toISOString() ?? null

const roundColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => [
  ...(withTeam ? [{ key: 'team', label: text.rounds.team }] : []),
  { key: 'round', label: text.rounds.round },
  { key: 'status', label: text.rounds.status },
  { key: 'startedAt', label: text.rounds.startedAt, type: 'datetime' as const },
  { key: 'closedAt', label: text.rounds.closedAt, type: 'datetime' as const },
]

const ratingColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => [
  ...(withTeam ? [{ key: 'team', label: text.ratings.team }] : []),
  { key: 'round', label: text.ratings.round },
  { key: 'kind', label: text.ratings.kind },
  { key: 'status', label: text.ratings.status },
  { key: 'assessor', label: text.ratings.assessor },
  { key: 'submittedAt', label: text.ratings.submittedAt, type: 'datetime' as const },
  { key: 'dimension', label: text.ratings.dimension },
  { key: 'level', label: text.ratings.level, type: 'number' as const },
  { key: 'rationale', label: text.ratings.rationale },
  { key: 'evidence', label: text.ratings.evidence },
]

const suggestionColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => [
  ...(withTeam ? [{ key: 'team', label: text.suggestions.team }] : []),
  { key: 'dimension', label: text.suggestions.dimension },
  { key: 'targetLevel', label: text.suggestions.targetLevel, type: 'number' as const },
  { key: 'title', label: text.suggestions.suggestionTitle },
  { key: 'description', label: text.suggestions.description },
  { key: 'source', label: text.suggestions.source },
  { key: 'status', label: text.suggestions.status },
  { key: 'createdAt', label: text.suggestions.createdAt, type: 'datetime' as const },
]

async function subjectTables(db: Tx, userId: string, locale: Locale): Promise<ExportTable[]> {
  const r = messages(locale).readiness
  const text = r.export
  const started = await db
    .select({ round: readinessRound, teamName: team.name })
    .from(readinessRound)
    .innerJoin(team, eq(team.id, readinessRound.teamId))
    .where(eq(readinessRound.startedBy, userId))
    .orderBy(asc(readinessRound.startedAt), asc(readinessRound.id))
  const ratings = await db
    .select({
      assessment: readinessAssessment,
      rating: readinessRating,
      roundTitle: readinessRound.title,
      teamName: team.name,
      dimension: readinessDimension.name,
    })
    .from(readinessAssessment)
    .innerJoin(readinessRound, eq(readinessRound.id, readinessAssessment.roundId))
    .innerJoin(team, eq(team.id, readinessAssessment.teamId))
    .innerJoin(readinessRating, eq(readinessRating.assessmentId, readinessAssessment.id))
    .innerJoin(readinessDimension, eq(readinessDimension.id, readinessRating.dimensionId))
    .where(eq(readinessAssessment.assessorId, userId))
    .orderBy(
      asc(readinessRound.startedAt),
      asc(readinessAssessment.id),
      asc(readinessDimension.position),
      asc(readinessRating.id),
    )
  const suggestions = await db
    .select({
      suggestion: readinessSuggestion,
      teamName: team.name,
      dimension: readinessDimension.name,
    })
    .from(readinessSuggestion)
    .innerJoin(team, eq(team.id, readinessSuggestion.teamId))
    .innerJoin(readinessDimension, eq(readinessDimension.id, readinessSuggestion.dimensionId))
    .where(or(eq(readinessSuggestion.createdBy, userId), eq(readinessSuggestion.updatedBy, userId)))
    .orderBy(asc(readinessSuggestion.createdAt), asc(readinessSuggestion.id))

  return [
    {
      id: 'readiness.rounds',
      title: text.rounds.titleStarted,
      columns: roundColumns(text, true),
      rows: started.map(({ round, teamName }) => ({
        team: teamName,
        round: round.title,
        status: r.roundStatus[round.status],
        startedAt: iso(round.startedAt),
        closedAt: iso(round.closedAt),
      })),
    },
    {
      id: 'readiness.ratings',
      title: text.ratings.titleGiven,
      columns: ratingColumns(text, true).filter((column) => column.key !== 'assessor'),
      rows: ratings.map((row) => ({
        team: row.teamName,
        round: row.roundTitle,
        kind: r.kind[row.assessment.kind],
        status: r.assessmentStatus[row.assessment.status],
        submittedAt: iso(row.assessment.submittedAt),
        dimension: row.dimension,
        level: row.rating.level,
        rationale: row.rating.rationale,
        evidence: row.rating.evidence,
      })),
    },
    {
      id: 'readiness.suggestions',
      title: text.suggestions.titleAuthored,
      columns: suggestionColumns(text, true),
      rows: suggestions.map(({ suggestion, teamName, dimension }) => ({
        team: teamName,
        dimension,
        targetLevel: suggestion.targetLevel,
        title: suggestion.title,
        description: suggestion.description,
        source: r.suggestions.source[suggestion.source],
        status: r.suggestions.status[suggestion.status],
        createdAt: iso(suggestion.createdAt),
      })),
    },
  ]
}

function assessmentStatus(r: Texts, assessment: AssessmentDto | null): string {
  return r.assessmentStatus[assessment?.status ?? 'none']
}

function teamRatingRows(r: Texts, rounds: RoundDto[], dimensionName: Map<string, string>) {
  return rounds.flatMap((round) =>
    [round.self, round.external]
      // Only what the comparison page would show the caller.
      .filter((assessment): assessment is AssessmentDto => Boolean(assessment?.visible))
      .flatMap((assessment) =>
        assessment.ratings.map((rating) => ({
          round: round.title,
          kind: r.kind[assessment.kind],
          status: r.assessmentStatus[assessment.status],
          assessor: assessment.assessorName,
          submittedAt: assessment.submittedAt,
          dimension: dimensionName.get(rating.dimensionId) ?? null,
          level: rating.level,
          rationale: rating.rationale,
          evidence: rating.evidence,
        })),
      ),
  )
}

function teamSuggestionRows(
  r: Texts,
  suggestions: SuggestionDto[],
  dimensionName: Map<string, string>,
) {
  return suggestions.map((suggestion) => ({
    dimension: dimensionName.get(suggestion.dimensionId) ?? null,
    targetLevel: suggestion.targetLevel,
    title: suggestion.title,
    description: suggestion.description,
    source: r.suggestions.source[suggestion.source],
    status: r.suggestions.status[suggestion.status],
    createdAt: suggestion.createdAt,
  }))
}

/** Dimension names of all models the rounds used (older rounds may use another version). */
async function dimensionNames(db: Tx, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const rows = await db
    .select({ id: readinessDimension.id, name: readinessDimension.name })
    .from(readinessDimension)
    .where(inArray(readinessDimension.id, ids))
  return new Map(rows.map((row) => [row.id, row.name]))
}

export const readinessExportSource: ExportSource = {
  id: 'readiness',
  moduleId: 'readiness',
  auditLabels: { de: de.audit.actions, en: en.audit.actions },
  subjectColumns: [
    'readiness_round.started_by',
    'readiness_assessment.assessor_id',
    'readiness_suggestion.created_by',
    'readiness_suggestion.updated_by',
  ],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    return { tables: await subjectTables(db, subject.userId, ctx.locale) }
  },
  async team(db, ctx, teamId) {
    const r = messages(ctx.locale).readiness
    const text = r.export
    const tables: ExportTable[] = []
    if (ctx.can('readiness.status.read', { teamId })) {
      const readiness = await getTeamReadiness(db, ctx, teamId)
      const suggestions = ctx.can('readiness.suggestion.read', { teamId })
        ? await listSuggestions(db, ctx, teamId)
        : []
      const ids = new Set<string>()
      for (const round of readiness.rounds) {
        for (const assessment of [round.self, round.external]) {
          for (const rating of assessment?.ratings ?? []) ids.add(rating.dimensionId)
        }
      }
      for (const suggestion of suggestions) ids.add(suggestion.dimensionId)
      const names = await dimensionNames(db, [...ids])
      tables.push(
        {
          id: 'readiness.rounds',
          title: text.rounds.title,
          columns: [
            ...roundColumns(text, false),
            { key: 'self', label: text.rounds.self },
            { key: 'external', label: text.rounds.external },
          ],
          rows: [...readiness.rounds].reverse().map((round) => ({
            round: round.title,
            status: r.roundStatus[round.status],
            startedAt: round.startedAt,
            closedAt: round.closedAt,
            self: assessmentStatus(r, round.self),
            external: assessmentStatus(r, round.external),
          })),
        },
        {
          id: 'readiness.ratings',
          title: text.ratings.title,
          columns: ratingColumns(text, false),
          rows: teamRatingRows(r, [...readiness.rounds].reverse(), names),
        },
        {
          id: 'readiness.suggestions',
          title: text.suggestions.title,
          columns: suggestionColumns(text, false),
          rows: teamSuggestionRows(r, suggestions, names),
        },
      )
    }
    return { tables }
  },
}
