import { and, asc, eq, inArray } from 'drizzle-orm'
import type { Tx } from '#layers/core/server/db/client'
import { team } from '#layers/core/server/db/schema'
import type { RequestContext } from '#layers/core/server/services/context'
import { createTask } from '#layers/core/server/services/tasks'
import { requireTeamAccess } from '#layers/core/server/services/teams'
import { conflict, notFound } from '#layers/core/shared/errors'
import { localized } from '#layers/core/shared/locale'
import type { z } from 'zod'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { AiSuggestionRequest, AiSuggestionResult } from '../../shared/ai'
import type { SuggestionDraft } from '../../shared/logic'
import {
  compareAssessments,
  effectiveLevels,
  ruleBasedSuggestions,
  suggestionKey,
} from '../../shared/logic'
import type {
  SuggestionDto,
  SuggestionSourceRef,
  suggestionConvertSchema,
  suggestionUpdateSchema,
} from '../../shared/types'
import { MAX_LEVEL } from '../../shared/types'
import { readinessRound, readinessSuggestion } from '../db/schema'
import { requireActiveModel } from './model'
import { getRoundForAdvisory } from './rounds'

type SuggestionRow = typeof readinessSuggestion.$inferSelect

const messages = localized({ de, en })

function toDto(row: SuggestionRow): SuggestionDto {
  return {
    id: row.id,
    teamId: row.teamId,
    roundId: row.roundId,
    dimensionId: row.dimensionId,
    targetLevel: row.targetLevel,
    source: row.source,
    title: row.title,
    description: row.description,
    sources: row.sources,
    status: row.status,
    taskId: row.taskId,
    createdAt: row.createdAt.toISOString(),
  }
}

/** Suggestions of a team. Founders only see what the advisory team has released. */
export async function listSuggestions(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<SuggestionDto[]> {
  await requireTeamAccess(db, ctx, teamId, 'readiness.suggestion.read')
  const released = ctx.can('readiness.suggestion.manage', { teamId })
    ? undefined
    : inArray(readinessSuggestion.status, ['approved', 'converted'])
  const rows = await db
    .select()
    .from(readinessSuggestion)
    .where(and(eq(readinessSuggestion.teamId, teamId), released))
    // The id is the tiebreaker: suggestions of one run share a timestamp, and the order must not change when one is edited.
    .orderBy(
      asc(readinessSuggestion.targetLevel),
      asc(readinessSuggestion.createdAt),
      asc(readinessSuggestion.id),
    )
  return rows.map(toDto)
}

export interface SuggestionContext {
  roundId: string
  teamId: string
  /** Rule-based drafts that do not exist yet. */
  ruleDrafts: SuggestionDraft[]
  /** Input for the AI suggester; `null` when no dimension has a next level. */
  aiRequest: AiSuggestionRequest | null
  existingKeys: Set<string>
}

/**
 * Step 1 of generating suggestions (inside a transaction): checks access and
 * collects everything that is needed. The slow AI call happens outside.
 */
export async function prepareSuggestions(
  db: Tx,
  ctx: RequestContext,
  roundId: string,
): Promise<SuggestionContext> {
  const [round] = await db
    .select({ id: readinessRound.id, teamId: readinessRound.teamId, teamName: team.name })
    .from(readinessRound)
    .innerJoin(team, eq(team.id, readinessRound.teamId))
    .where(eq(readinessRound.id, roundId))
  if (!round) throw notFound('round_not_found')
  ctx.authorize('readiness.suggestion.manage', { teamId: round.teamId })

  const model = await requireActiveModel(db, ctx.organization.id)
  const dto = await getRoundForAdvisory(db, roundId)
  const levels = effectiveLevels(model.dimensions, dto?.self, dto?.external)
  if (levels.every((entry) => entry.level === null)) throw conflict('no_assessment_submitted')

  const existing = await db
    .select({
      dimensionId: readinessSuggestion.dimensionId,
      targetLevel: readinessSuggestion.targetLevel,
      title: readinessSuggestion.title,
    })
    .from(readinessSuggestion)
    .where(eq(readinessSuggestion.roundId, roundId))
  const existingKeys = new Set(
    existing.map((row) => suggestionKey(row.dimensionId, row.targetLevel, row.title)),
  )

  const comparison = compareAssessments(
    model.dimensions,
    dto?.self?.ratings,
    dto?.external?.ratings,
  )
  const dimensions = model.dimensions.flatMap((dimension) => {
    const current = levels.find((entry) => entry.dimensionId === dimension.id)?.level ?? null
    const next =
      current !== null && current < MAX_LEVEL
        ? dimension.levels.find((l) => l.level === current + 1)
        : null
    if (current === null || !next) return []
    const row = comparison.rows.find((entry) => entry.dimensionId === dimension.id)
    return [
      {
        dimensionId: dimension.id,
        key: dimension.key,
        name: dimension.name,
        currentLevel: current,
        nextLevel: next,
        selfRationale: row?.selfRationale ?? '',
        externalRationale: row?.externalRationale ?? '',
      },
    ]
  })

  return {
    roundId,
    teamId: round.teamId,
    // Suggestions are shared content of the organization: its default language.
    ruleDrafts: ruleBasedSuggestions(
      model,
      levels,
      messages(ctx.organization.defaultLocale).readiness.suggestions.ruleDescription,
    ).filter(
      (draft) =>
        !existingKeys.has(suggestionKey(draft.dimensionId, draft.targetLevel, draft.title)),
    ),
    aiRequest: dimensions.length
      ? { teamId: round.teamId, teamName: round.teamName, dimensions }
      : null,
    existingKeys,
  }
}

/** Step 2: stores the drafts as proposals for the advisory team to review. */
export async function storeSuggestions(
  db: Tx,
  ctx: RequestContext,
  context: SuggestionContext,
  aiResults: AiSuggestionResult[],
): Promise<{ created: number; rule: number; ai: number }> {
  ctx.authorize('readiness.suggestion.manage', { teamId: context.teamId })
  const seen = new Set(context.existingKeys)
  const values: Array<SuggestionDraft & { sources: SuggestionSourceRef[] }> = []
  for (const draft of [
    ...context.ruleDrafts.map((entry) => ({ ...entry, sources: [] as SuggestionSourceRef[] })),
    ...aiResults.map((entry) => ({ ...entry, source: 'ai' as const })),
  ]) {
    const key = suggestionKey(draft.dimensionId, draft.targetLevel, draft.title)
    if (seen.has(key) || !draft.title.trim()) continue
    seen.add(key)
    values.push(draft)
  }
  if (values.length > 0) {
    await db.insert(readinessSuggestion).values(
      values.map((draft) => ({
        organizationId: ctx.organization.id,
        teamId: context.teamId,
        roundId: context.roundId,
        dimensionId: draft.dimensionId,
        targetLevel: draft.targetLevel,
        source: draft.source,
        title: draft.title.trim().slice(0, 200),
        description: draft.description.trim().slice(0, 4000),
        sources: draft.sources,
        createdBy: ctx.user.id,
      })),
    )
  }
  return {
    created: values.length,
    rule: values.filter((draft) => draft.source === 'rule').length,
    ai: values.filter((draft) => draft.source === 'ai').length,
  }
}

async function loadSuggestion(
  db: Tx,
  ctx: RequestContext,
  suggestionId: string,
): Promise<SuggestionRow> {
  const [row] = await db
    .select()
    .from(readinessSuggestion)
    .where(eq(readinessSuggestion.id, suggestionId))
  if (!row) throw notFound('suggestion_not_found')
  ctx.authorize('readiness.suggestion.manage', { teamId: row.teamId })
  return row
}

/** Edit, release (`approved`) or reject a suggestion. Converted ones are frozen. */
export async function updateSuggestion(
  db: Tx,
  ctx: RequestContext,
  suggestionId: string,
  patch: z.output<typeof suggestionUpdateSchema>,
): Promise<SuggestionDto> {
  const current = await loadSuggestion(db, ctx, suggestionId)
  if (current.status === 'converted') throw conflict('suggestion_already_converted')
  const [row] = await db
    .update(readinessSuggestion)
    .set({ ...patch, updatedBy: ctx.user.id })
    .where(eq(readinessSuggestion.id, suggestionId))
    .returning()
  return toDto(row!)
}

/** Turns a suggestion into a task or milestone for the team. */
export async function convertSuggestion(
  db: Tx,
  ctx: RequestContext,
  suggestionId: string,
  input: z.output<typeof suggestionConvertSchema>,
): Promise<SuggestionDto> {
  const current = await loadSuggestion(db, ctx, suggestionId)
  if (current.status === 'converted') throw conflict('suggestion_already_converted')
  if (current.status === 'rejected') throw conflict('suggestion_rejected')

  const sources = current.sources.length
    ? `\n\nQuellen aus der Wissensdatenbank:\n${current.sources.map((source) => `- ${source.title}`).join('\n')}`
    : ''
  const created = await createTask(db, ctx, {
    teamId: current.teamId,
    title: current.title,
    description: `${current.description}${sources}`.trim(),
    kind: input.kind,
    audience: 'team',
    dueDate: input.dueDate,
    sourceType: 'readiness_suggestion',
    sourceId: current.id,
  })
  const [row] = await db
    .update(readinessSuggestion)
    .set({ status: 'converted', taskId: created.id, updatedBy: ctx.user.id })
    .where(eq(readinessSuggestion.id, suggestionId))
    .returning()
  return toDto(row!)
}
