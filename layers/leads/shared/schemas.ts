import { z } from 'zod'
import { isDayKey } from '../../core/shared/time'

/** Zod schemas and DTO types of the leads module (Mini-CRM of the founding teams). */

export const LEADS_CONTACT_KINDS = ['customer', 'partner', 'investor', 'other'] as const
export type LeadsContactKind = (typeof LEADS_CONTACT_KINDS)[number]

export const LEADS_ACTIVITY_KINDS = ['call', 'meeting', 'email', 'note'] as const
export type LeadsActivityKind = (typeof LEADS_ACTIVITY_KINDS)[number]

export const LEADS_PAGE_SIZE = 25
export const LEADS_MAX_STAGES = 12

/** Query strings and cleared fields send "" – treat that as "not set". */
const blankToUndefined = (value: unknown) => (value === '' ? undefined : value)
const blankToNull = (value: unknown) => (value === '' ? null : value)

const day = z.string().refine(isDayKey, { message: 'invalid_date' })
const optionalDay = z.preprocess(blankToNull, day.nullable())

// --- contacts ---------------------------------------------------------------

const contactFields = {
  name: z.string().trim().min(1).max(200),
  company: z.string().trim().max(200),
  role: z.string().trim().max(200),
  email: z.union([z.literal(''), z.email().max(320)]),
  phone: z
    .string()
    .trim()
    .max(50)
    .regex(/^[\d\s+()/.-]*$/, { message: 'invalid_phone' }),
  kind: z.enum(LEADS_CONTACT_KINDS),
  /** `null`: not in the pipeline. */
  stageId: z.preprocess(blankToNull, z.uuid().nullable()),
  notes: z.string().trim().max(10_000),
  nextStep: z.string().trim().max(300),
  nextStepOn: optionalDay,
}

export const contactCreateSchema = z.object({
  name: contactFields.name,
  company: contactFields.company.default(''),
  role: contactFields.role.default(''),
  email: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : value),
    contactFields.email.default(''),
  ),
  phone: contactFields.phone.default(''),
  kind: contactFields.kind.default('customer'),
  stageId: contactFields.stageId.default(null),
  notes: contactFields.notes.default(''),
  nextStep: contactFields.nextStep.default(''),
  nextStepOn: contactFields.nextStepOn.default(null),
})
export type ContactCreateInput = z.input<typeof contactCreateSchema>

export const contactUpdateSchema = z
  .object({
    ...contactFields,
    email: z.preprocess(
      (value) => (typeof value === 'string' ? value.trim() : value),
      contactFields.email,
    ),
  })
  .partial()
export type ContactUpdateInput = z.input<typeof contactUpdateSchema>

export const CONTACT_SORTS = ['name', 'nextStep', 'updated'] as const
export type ContactSort = (typeof CONTACT_SORTS)[number]

export const contactListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  q: z.preprocess(blankToUndefined, z.string().trim().max(100).optional()),
  kind: z.preprocess(blankToUndefined, z.enum(LEADS_CONTACT_KINDS).optional()),
  /** A stage id, or `none` for contacts outside the pipeline. */
  stage: z.preprocess(blankToUndefined, z.union([z.literal('none'), z.uuid()]).optional()),
  sort: z.preprocess(blankToUndefined, z.enum(CONTACT_SORTS).default('name')),
})
export type ContactListQuery = z.output<typeof contactListQuerySchema>

/** Kanban move: into a stage of the same team, at a position (0 = top). */
export const contactMoveSchema = z.object({
  stageId: z.uuid(),
  position: z.number().int().min(0).max(10_000),
})

// --- stages -----------------------------------------------------------------

/**
 * The whole pipeline at once, in order: entries with an `id` are kept
 * (renamed, moved), new ones are created, missing ones are removed – their
 * contacts leave the pipeline.
 */
export const stagesUpdateSchema = z.object({
  stages: z
    .array(z.object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(60) }))
    .max(LEADS_MAX_STAGES)
    .refine(
      (stages) =>
        new Set(stages.map((stage) => stage.name.toLocaleLowerCase('de'))).size === stages.length,
      { message: 'duplicate_name' },
    )
    .refine(
      (stages) => {
        const ids = stages.flatMap((stage) => (stage.id ? [stage.id] : []))
        return new Set(ids).size === ids.length
      },
      { message: 'duplicate_id' },
    ),
})
export type StagesUpdateInput = z.input<typeof stagesUpdateSchema>

// --- activities ---------------------------------------------------------------

export const activityCreateSchema = z.object({
  kind: z.enum(LEADS_ACTIVITY_KINDS),
  body: z.string().trim().min(1).max(5000),
  happenedOn: day,
})
export type ActivityCreateInput = z.input<typeof activityCreateSchema>

// --- DTOs -------------------------------------------------------------------

export interface LeadsStageDto {
  id: string
  name: string
  position: number
  contactCount: number
}

export interface LeadsContactSummaryDto {
  id: string
  teamId: string
  name: string
  company: string
  role: string
  kind: LeadsContactKind
  stageId: string | null
  stageName: string | null
  nextStep: string
  nextStepOn: string | null
  lastActivityOn: string | null
  updatedAt: string
}

export interface LeadsContactPageDto {
  items: LeadsContactSummaryDto[]
  total: number
  page: number
  pageSize: number
}

export interface LeadsActivityDto {
  id: string
  kind: LeadsActivityKind
  body: string
  happenedOn: string
  createdByName: string | null
  createdAt: string
}

export interface LeadsContactDto extends LeadsContactSummaryDto {
  teamName: string
  email: string
  phone: string
  notes: string
  createdAt: string
  activities: LeadsActivityDto[]
}

export interface LeadsBoardCard {
  id: string
  name: string
  company: string
  kind: LeadsContactKind
  nextStep: string
  nextStepOn: string | null
}

export interface LeadsBoardDto {
  stages: Array<{ id: string; name: string; items: LeadsBoardCard[] }>
  /** Contacts outside the pipeline. */
  unassigned: LeadsBoardCard[]
}

/** Header data of a team's pipeline page and the team tab. */
export interface LeadsTeamDto {
  team: { id: string; name: string }
  stages: LeadsStageDto[]
  contactCount: number
  byKind: Record<LeadsContactKind, number>
  /** Contacts whose next step is due within the next 14 days or overdue, earliest first. */
  upcoming: LeadsContactSummaryDto[]
}
