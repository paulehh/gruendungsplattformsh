import { z } from 'zod'

export const MIN_LEVEL = 1
export const MAX_LEVEL = 9

export const ASSESSMENT_KINDS = ['self', 'external'] as const
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number]
export type AssessmentStatus = 'draft' | 'submitted'
export type RoundStatus = 'open' | 'closed'

export const SUGGESTION_SOURCES = ['rule', 'ai', 'manual'] as const
export type SuggestionSource = (typeof SUGGESTION_SOURCES)[number]
export const SUGGESTION_STATUSES = ['proposed', 'approved', 'rejected', 'converted'] as const
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number]

// --- Model -------------------------------------------------------------------

export interface ModelLevelDto {
  level: number
  title: string
  description: string
  criteria: string[]
}
export interface ModelDimensionDto {
  id: string
  key: string
  name: string
  shortName: string
  description: string
  position: number
  levels: ModelLevelDto[]
}
export interface ModelDto {
  id: string
  name: string
  description: string
  dimensions: ModelDimensionDto[]
}

const text = (max: number) => z.string().trim().max(max)

export const modelUpdateSchema = z.object({
  name: text(120).min(1),
  description: text(1000),
  dimensions: z
    .array(
      z.object({
        id: z.uuid(),
        name: text(80).min(1),
        shortName: text(24).min(1),
        description: text(500),
        levels: z
          .array(
            z.object({
              level: z.int().min(MIN_LEVEL).max(MAX_LEVEL),
              title: text(120).min(1),
              description: text(1000),
              criteria: z.array(text(300).min(1)).max(12),
            }),
          )
          .length(MAX_LEVEL),
      }),
    )
    .min(1),
})
export type ModelUpdateInput = z.infer<typeof modelUpdateSchema>

// --- Assessments ---------------------------------------------------------------

export interface RatingDto {
  dimensionId: string
  level: number | null
  rationale: string
  evidence: string
}
export interface AssessmentDto {
  id: string
  roundId: string
  teamId: string
  kind: AssessmentKind
  status: AssessmentStatus
  assessorName: string | null
  submittedAt: string | null
  updatedAt: string
  /** Empty when the caller may know the status but not the content (drafts of the other side). */
  ratings: RatingDto[]
  /** Whether `ratings` may be shown to the caller. */
  visible: boolean
}
export interface RoundDto {
  id: string
  teamId: string
  title: string
  status: RoundStatus
  startedAt: string
  closedAt: string | null
  self: AssessmentDto | null
  external: AssessmentDto | null
}

export const startAssessmentSchema = z.object({ kind: z.enum(ASSESSMENT_KINDS) })

export const ratingsSaveSchema = z.object({
  ratings: z
    .array(
      z.object({
        dimensionId: z.uuid(),
        level: z.int().min(MIN_LEVEL).max(MAX_LEVEL).nullable(),
        rationale: text(4000),
        evidence: text(4000),
      }),
    )
    .max(24),
})
export type RatingsSaveInput = z.infer<typeof ratingsSaveSchema>

/** Everything the assessment wizard needs. */
export interface AssessmentFormDto {
  assessment: AssessmentDto
  round: { id: string; title: string; status: RoundStatus }
  team: { id: string; name: string }
  model: ModelDto
  /** Submitted self-assessment of the same round, shown next to an external assessment. */
  counterpart: AssessmentDto | null
  editable: boolean
}

/** Everything the team readiness page needs. */
/**
 * A hint another module shows next to a dimension (see
 * server/services/dimension-hints.ts). Texts are i18n keys of that module.
 */
export interface DimensionHintDto {
  id: string
  /** Key of the dimension in the model, e.g. `ip`. */
  dimensionKey: string
  /** i18n key and parameters of the text; `count` selects the plural form. */
  textKey: string
  params: Record<string, string | number>
  count?: number
  /** Optional second line (i18n key + parameters). */
  detailKey?: string
  detailParams?: Record<string, string | number>
  /** Parameters that hold a calendar day (`YYYY-MM-DD`) and are formatted by the client. */
  dayParams?: string[]
  /** Link to the module's view and the i18n key of its label. */
  to: string
  linkKey: string
  icon: string
}

export interface TeamReadinessDto {
  team: { id: string; name: string; tagline: string }
  model: ModelDto
  /** Newest first. */
  rounds: RoundDto[]
  /** Hints of other modules per dimension. */
  hints: DimensionHintDto[]
  permissions: {
    canSelfAssess: boolean
    canExternalAssess: boolean
    canManageRounds: boolean
    canManageSuggestions: boolean
  }
}

/** One row of the advisory overview. */
export interface TeamStatusDto {
  teamId: string
  teamName: string
  phaseName: string | null
  roundId: string | null
  roundTitle: string | null
  roundStatus: RoundStatus | null
  selfStatus: AssessmentStatus | null
  externalStatus: AssessmentStatus | null
  /** Level per dimension key from the authoritative assessment (external, else self). */
  levels: Record<string, number>
  average: number | null
  majorDeviations: number
  updatedAt: string | null
}

// --- Suggestions ---------------------------------------------------------------

export interface SuggestionSourceRef {
  articleId: string
  slug: string
  title: string
}
export interface SuggestionDto {
  id: string
  teamId: string
  roundId: string
  dimensionId: string
  targetLevel: number
  source: SuggestionSource
  title: string
  description: string
  sources: SuggestionSourceRef[]
  status: SuggestionStatus
  taskId: string | null
  createdAt: string
}

export const suggestionGenerateSchema = z.object({ includeAi: z.boolean().default(true) })

export const suggestionUpdateSchema = z
  .object({
    title: text(200).min(1),
    description: text(4000),
    status: z.enum(['proposed', 'approved', 'rejected']),
  })
  .partial()

export const suggestionConvertSchema = z.object({
  kind: z.enum(['task', 'milestone']).default('task'),
  dueDate: z.iso.date().nullable().default(null),
})
