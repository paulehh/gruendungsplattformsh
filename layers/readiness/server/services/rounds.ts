import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Tx } from '#layers/core/server/db/client'
import { team, user } from '#layers/core/server/db/schema'
import type { RequestContext } from '#layers/core/server/services/context'
import { listTeams, requireTeamAccess } from '#layers/core/server/services/teams'
import { conflict, invalid, notFound } from '#layers/core/shared/errors'
import type { ViewerSide } from '../../shared/logic'
import {
  average,
  canSeeAssessment,
  compareAssessments,
  effectiveLevels,
  validateForSubmit,
} from '../../shared/logic'
import type {
  AssessmentDto,
  AssessmentFormDto,
  AssessmentKind,
  RatingDto,
  RatingsSaveInput,
  RoundDto,
  TeamReadinessDto,
  TeamStatusDto,
} from '../../shared/types'
import { readinessAssessment, readinessRating, readinessRound } from '../db/schema'
import { loadDimensionHints } from './dimension-hints'
import { requireActiveModel } from './model'

type RoundRow = typeof readinessRound.$inferSelect
type AssessmentRow = typeof readinessAssessment.$inferSelect & { assessorName: string | null }
type RatingRow = typeof readinessRating.$inferSelect

export function viewerSide(ctx: RequestContext): ViewerSide {
  return ctx.actor.role === 'founder' ? 'team' : 'advisory'
}

/** Action a caller needs to edit an assessment of the given kind. */
const EDIT_ACTION = {
  self: 'readiness.self.assess',
  external: 'readiness.external.assess',
} as const satisfies Record<AssessmentKind, string>

// --- Loading -------------------------------------------------------------------

interface LoadedRounds {
  rounds: RoundRow[]
  assessments: AssessmentRow[]
  ratings: RatingRow[]
}

/** Rounds of the given teams with assessments and ratings: 3 queries, whatever the size. */
async function loadRounds(db: Tx, teamIds: string[]): Promise<LoadedRounds> {
  if (teamIds.length === 0) return { rounds: [], assessments: [], ratings: [] }
  const rounds = await db
    .select()
    .from(readinessRound)
    .where(inArray(readinessRound.teamId, teamIds))
    .orderBy(desc(readinessRound.startedAt))
  if (rounds.length === 0) return { rounds, assessments: [], ratings: [] }

  const assessments = await db
    .select({ assessment: readinessAssessment, assessorName: user.name })
    .from(readinessAssessment)
    .leftJoin(user, eq(user.id, readinessAssessment.assessorId))
    .where(
      inArray(
        readinessAssessment.roundId,
        rounds.map((round) => round.id),
      ),
    )
  const ratings = assessments.length
    ? await db
        .select()
        .from(readinessRating)
        .where(
          inArray(
            readinessRating.assessmentId,
            assessments.map((row) => row.assessment.id),
          ),
        )
    : []
  return {
    rounds,
    assessments: assessments.map((row) => ({ ...row.assessment, assessorName: row.assessorName })),
    ratings,
  }
}

function toRatingDto(row: RatingRow): RatingDto {
  return {
    dimensionId: row.dimensionId,
    level: row.level,
    rationale: row.rationale,
    evidence: row.evidence,
  }
}

function toAssessmentDto(
  row: AssessmentRow,
  ratings: RatingRow[],
  visible: boolean,
): AssessmentDto {
  return {
    id: row.id,
    roundId: row.roundId,
    teamId: row.teamId,
    kind: row.kind,
    status: row.status,
    assessorName: visible ? row.assessorName : null,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    // Content the viewer may not see never leaves the server.
    ratings: visible
      ? ratings.filter((rating) => rating.assessmentId === row.id).map(toRatingDto)
      : [],
    visible,
  }
}

function toRoundDtos(loaded: LoadedRounds, viewer: ViewerSide): RoundDto[] {
  return loaded.rounds.map((round) => {
    const inRound = loaded.assessments.filter((assessment) => assessment.roundId === round.id)
    const self = inRound.find((assessment) => assessment.kind === 'self') ?? null
    const external = inRound.find((assessment) => assessment.kind === 'external') ?? null
    const roundClosed = round.status === 'closed'
    const visible = (own: AssessmentRow, other: AssessmentRow | null) =>
      canSeeAssessment(viewer, own.kind, {
        status: own.status,
        counterpartSubmitted: other?.status === 'submitted',
        roundClosed,
      })
    return {
      id: round.id,
      teamId: round.teamId,
      title: round.title,
      status: round.status,
      startedAt: round.startedAt.toISOString(),
      closedAt: round.closedAt?.toISOString() ?? null,
      self: self ? toAssessmentDto(self, loaded.ratings, visible(self, external)) : null,
      external: external
        ? toAssessmentDto(external, loaded.ratings, visible(external, self))
        : null,
    }
  })
}

// --- Reading --------------------------------------------------------------------

export async function getTeamReadiness(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<TeamReadinessDto> {
  const found = await requireTeamAccess(db, ctx, teamId, 'readiness.status.read')
  const [details] = await db.select({ tagline: team.tagline }).from(team).where(eq(team.id, teamId))
  const model = await requireActiveModel(db, ctx.organization.id)
  const loaded = await loadRounds(db, [teamId])
  return {
    team: { id: found.id, name: found.name, tagline: details?.tagline ?? '' },
    model,
    rounds: toRoundDtos(loaded, viewerSide(ctx)),
    hints: await loadDimensionHints(db, ctx, teamId),
    permissions: {
      canSelfAssess: ctx.can('readiness.self.assess', { teamId }),
      canExternalAssess: ctx.can('readiness.external.assess', { teamId }),
      canManageRounds: ctx.can('readiness.round.manage', { teamId }),
      canManageSuggestions: ctx.can('readiness.suggestion.manage', { teamId }),
    },
  }
}

/** Status of every team the caller may see – the advisory overview. */
export async function listTeamStatuses(db: Tx, ctx: RequestContext): Promise<TeamStatusDto[]> {
  ctx.teamScope('readiness.status.read')
  const teams = await listTeams(db, ctx)
  const model = await requireActiveModel(db, ctx.organization.id)
  const loaded = await loadRounds(
    db,
    teams.map((entry) => entry.id),
  )
  const rounds = toRoundDtos(loaded, viewerSide(ctx))

  return teams.map((entry): TeamStatusDto => {
    const teamRounds = rounds.filter((round) => round.teamId === entry.id)
    const latest = teamRounds[0] ?? null
    // Levels come from the newest round that has something to show.
    const withLevels = teamRounds.find((round) =>
      effectiveLevels(model.dimensions, round.self, round.external).some(
        (level) => level.level !== null,
      ),
    )
    const levels = withLevels
      ? effectiveLevels(model.dimensions, withLevels.self, withLevels.external)
      : []
    const comparison = withLevels
      ? compareAssessments(model.dimensions, withLevels.self?.ratings, withLevels.external?.ratings)
      : null
    return {
      teamId: entry.id,
      teamName: entry.name,
      phaseName: entry.phaseName,
      roundId: latest?.id ?? null,
      roundTitle: latest?.title ?? null,
      roundStatus: latest?.status ?? null,
      selfStatus: latest?.self?.status ?? null,
      externalStatus: latest?.external?.status ?? null,
      levels: Object.fromEntries(
        model.dimensions.flatMap((dimension) => {
          const level = levels.find((item) => item.dimensionId === dimension.id)?.level
          return typeof level === 'number' ? [[dimension.key, level]] : []
        }),
      ),
      average: average(levels.map((level) => level.level)),
      majorDeviations: comparison?.majorCount ?? 0,
      updatedAt: latest ? (latest.closedAt ?? latest.startedAt) : null,
    }
  })
}

// --- Writing --------------------------------------------------------------------

/**
 * Starts (or continues) an assessment of the given kind. Uses the team's open
 * round or opens a new one.
 */
export async function startAssessment(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  kind: AssessmentKind,
): Promise<{ assessmentId: string; roundId: string }> {
  await requireTeamAccess(db, ctx, teamId, EDIT_ACTION[kind])
  const model = await requireActiveModel(db, ctx.organization.id)

  let [round] = await db
    .select()
    .from(readinessRound)
    .where(and(eq(readinessRound.teamId, teamId), eq(readinessRound.status, 'open')))
  if (!round) {
    const [{ total } = { total: 0 }] = await db
      .select({ total: count() })
      .from(readinessRound)
      .where(eq(readinessRound.teamId, teamId))
    ;[round] = await db
      .insert(readinessRound)
      .values({
        organizationId: ctx.organization.id,
        teamId,
        modelId: model.id,
        title: `Bewertungsrunde ${total + 1}`,
        startedBy: ctx.user.id,
      })
      .returning()
  }

  const [existing] = await db
    .select()
    .from(readinessAssessment)
    .where(and(eq(readinessAssessment.roundId, round!.id), eq(readinessAssessment.kind, kind)))
  if (existing) {
    if (existing.status === 'submitted') throw conflict('assessment_already_submitted')
    return { assessmentId: existing.id, roundId: round!.id }
  }
  const [created] = await db
    .insert(readinessAssessment)
    .values({
      organizationId: ctx.organization.id,
      roundId: round!.id,
      teamId,
      kind,
      assessorId: ctx.user.id,
    })
    .returning({ id: readinessAssessment.id })
  return { assessmentId: created!.id, roundId: round!.id }
}

/** Loads an assessment for editing and checks that the caller may edit this kind. */
async function loadEditable(db: Tx, ctx: RequestContext, assessmentId: string) {
  const [row] = await db
    .select({
      assessment: readinessAssessment,
      round: readinessRound,
      teamName: team.name,
      assessorName: user.name,
    })
    .from(readinessAssessment)
    .innerJoin(readinessRound, eq(readinessRound.id, readinessAssessment.roundId))
    .innerJoin(team, eq(team.id, readinessAssessment.teamId))
    .leftJoin(user, eq(user.id, readinessAssessment.assessorId))
    .where(eq(readinessAssessment.id, assessmentId))
  if (!row) throw notFound('assessment_not_found')
  ctx.authorize(EDIT_ACTION[row.assessment.kind], { teamId: row.assessment.teamId })
  return {
    ...row,
    editable: row.assessment.status === 'draft' && row.round.status === 'open',
  }
}

export async function getAssessmentForm(
  db: Tx,
  ctx: RequestContext,
  assessmentId: string,
): Promise<AssessmentFormDto> {
  const row = await loadEditable(db, ctx, assessmentId)
  const model = await requireActiveModel(db, ctx.organization.id)
  const ratings = await db
    .select()
    .from(readinessRating)
    .where(eq(readinessRating.assessmentId, assessmentId))

  // An external assessment shows the team's submitted self-assessment next to it.
  let counterpart: AssessmentDto | null = null
  if (row.assessment.kind === 'external') {
    const [self] = await db
      .select({ assessment: readinessAssessment, assessorName: user.name })
      .from(readinessAssessment)
      .leftJoin(user, eq(user.id, readinessAssessment.assessorId))
      .where(
        and(
          eq(readinessAssessment.roundId, row.assessment.roundId),
          eq(readinessAssessment.kind, 'self'),
          eq(readinessAssessment.status, 'submitted'),
        ),
      )
    if (self) {
      const selfRatings = await db
        .select()
        .from(readinessRating)
        .where(eq(readinessRating.assessmentId, self.assessment.id))
      counterpart = toAssessmentDto(
        { ...self.assessment, assessorName: self.assessorName },
        selfRatings,
        true,
      )
    }
  }

  return {
    assessment: toAssessmentDto(
      { ...row.assessment, assessorName: row.assessorName },
      ratings,
      true,
    ),
    round: { id: row.round.id, title: row.round.title, status: row.round.status },
    team: { id: row.assessment.teamId, name: row.teamName },
    model,
    counterpart,
    editable: row.editable,
  }
}

export async function saveRatings(
  db: Tx,
  ctx: RequestContext,
  assessmentId: string,
  input: RatingsSaveInput,
): Promise<void> {
  const row = await loadEditable(db, ctx, assessmentId)
  if (!row.editable) throw conflict('assessment_not_editable')
  const model = await requireActiveModel(db, ctx.organization.id)
  const known = new Set(model.dimensions.map((dimension) => dimension.id))
  if (input.ratings.some((rating) => !known.has(rating.dimensionId)))
    throw invalid('unknown_dimension')
  if (input.ratings.length === 0) return

  await db
    .insert(readinessRating)
    .values(
      input.ratings.map((rating) => ({
        organizationId: ctx.organization.id,
        assessmentId,
        dimensionId: rating.dimensionId,
        level: rating.level,
        rationale: rating.rationale,
        evidence: rating.evidence,
      })),
    )
    .onConflictDoUpdate({
      target: [readinessRating.assessmentId, readinessRating.dimensionId],
      set: {
        level: sql`excluded.level`,
        rationale: sql`excluded.rationale`,
        evidence: sql`excluded.evidence`,
        updatedAt: new Date(),
      },
    })
  await db
    .update(readinessAssessment)
    .set({ assessorId: ctx.user.id, updatedAt: new Date() })
    .where(eq(readinessAssessment.id, assessmentId))
}

/**
 * Submits an assessment. Every dimension needs a level and a rationale. When
 * both assessments of the round are submitted the round closes automatically.
 */
export async function submitAssessment(
  db: Tx,
  ctx: RequestContext,
  assessmentId: string,
): Promise<{ roundId: string; teamId: string; roundClosed: boolean }> {
  const row = await loadEditable(db, ctx, assessmentId)
  if (!row.editable) throw conflict('assessment_not_editable')
  const model = await requireActiveModel(db, ctx.organization.id)
  const ratings = await db
    .select()
    .from(readinessRating)
    .where(eq(readinessRating.assessmentId, assessmentId))
  const issues = validateForSubmit(model.dimensions, ratings.map(toRatingDto))
  if (Object.keys(issues).length > 0) throw invalid('assessment_incomplete', issues)

  await db
    .update(readinessAssessment)
    .set({ status: 'submitted', submittedAt: new Date(), assessorId: ctx.user.id })
    .where(eq(readinessAssessment.id, assessmentId))

  const [other] = await db
    .select({ status: readinessAssessment.status })
    .from(readinessAssessment)
    .where(
      and(
        eq(readinessAssessment.roundId, row.assessment.roundId),
        eq(readinessAssessment.kind, row.assessment.kind === 'self' ? 'external' : 'self'),
      ),
    )
  const roundClosed = other?.status === 'submitted'
  if (roundClosed) {
    await db
      .update(readinessRound)
      .set({ status: 'closed', closedAt: new Date() })
      .where(eq(readinessRound.id, row.assessment.roundId))
  }
  return { roundId: row.assessment.roundId, teamId: row.assessment.teamId, roundClosed }
}

/** Closes a round although one side is missing (advisory team only). */
export async function closeRound(db: Tx, ctx: RequestContext, roundId: string): Promise<void> {
  const [round] = await db.select().from(readinessRound).where(eq(readinessRound.id, roundId))
  if (!round) throw notFound('round_not_found')
  ctx.authorize('readiness.round.manage', { teamId: round.teamId })
  if (round.status === 'closed') return
  const submitted = await db
    .select({ id: readinessAssessment.id })
    .from(readinessAssessment)
    .where(
      and(eq(readinessAssessment.roundId, roundId), eq(readinessAssessment.status, 'submitted')),
    )
    .orderBy(asc(readinessAssessment.createdAt))
  if (submitted.length === 0) throw conflict('round_without_assessment')
  await db
    .update(readinessRound)
    .set({ status: 'closed', closedAt: new Date() })
    .where(eq(readinessRound.id, roundId))
}

/** Round as the advisory team sees it – basis for suggestions. */
export async function getRoundForAdvisory(db: Tx, roundId: string): Promise<RoundDto | null> {
  const [round] = await db.select().from(readinessRound).where(eq(readinessRound.id, roundId))
  if (!round) return null
  const loaded = await loadRounds(db, [round.teamId])
  return toRoundDtos(loaded, 'advisory').find((entry) => entry.id === roundId) ?? null
}
