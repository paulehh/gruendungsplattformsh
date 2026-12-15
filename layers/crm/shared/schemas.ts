import { z } from 'zod'
import type { LinkDto } from '../../core/shared/links'
import { listExportFormatSchema } from '../../transfer/shared/schemas'
import type { TeamStatus } from '../../core/shared/schemas'
import { TEAM_STATUSES } from '../../core/shared/schemas'

/** Zod schemas and DTO types of the CRM, shared by client and server. */

export const APPOINTMENT_KINDS = ['consultation', 'deadline', 'event'] as const
export const CONSULTATION_SOURCES = ['assistant', 'manual'] as const
export const CONSULTATION_STATUSES = ['open', 'scheduled', 'done', 'dismissed'] as const
/** Topics founders can pick when they ask for a consultation themselves. */
export const CONSULTATION_TOPICS = [
  'general',
  'business_model',
  'funding',
  'legal',
  'ip',
  'team',
  'other',
] as const
export const TEAM_SORT_FIELDS = [
  'name',
  'phase',
  'university',
  'leadAdvisor',
  'status',
  'memberCount',
  'openTaskCount',
  'createdAt',
] as const

export type AppointmentKind = (typeof APPOINTMENT_KINDS)[number]
export type ConsultationSource = (typeof CONSULTATION_SOURCES)[number]
export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number]
export type TeamSortField = (typeof TEAM_SORT_FIELDS)[number]

/** Query strings send "" for cleared filters – treat that as "not set". */
const blankToUndefined = (value: unknown) => (value === '' ? undefined : value)
const optionalUuid = z.preprocess(blankToUndefined, z.uuid().optional())
const isoDate = z.iso.date()
const isoDateTime = z.iso.datetime({ offset: true })

// --- teams ------------------------------------------------------------------

export const teamListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  sort: z.enum(TEAM_SORT_FIELDS).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
  q: z.preprocess(blankToUndefined, z.string().trim().max(100).optional()),
  phaseId: optionalUuid,
  status: z.preprocess(blankToUndefined, z.enum(TEAM_STATUSES).optional()),
})
export type TeamListQuery = z.output<typeof teamListQuerySchema>

/** All teams matching search and filters of the table, as a file (J1). */
export const teamExportQuerySchema = teamListQuerySchema
  .omit({ page: true, pageSize: true })
  .extend({ format: listExportFormatSchema })
export type TeamExportQuery = z.output<typeof teamExportQuerySchema>

export const teamCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(200).default(''),
  description: z.string().trim().max(5000).default(''),
  universityId: z.uuid().nullable().default(null),
  /** `null` puts the team into the first phase. */
  phaseId: z.uuid().nullable().default(null),
  leadAdvisorId: z.uuid().nullable().default(null),
  foundedOn: isoDate.nullable().default(null),
})
export type TeamCreateInput = z.input<typeof teamCreateSchema>

export const teamUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    tagline: z.string().trim().max(200),
    description: z.string().trim().max(5000),
    universityId: z.uuid().nullable(),
    phaseId: z.uuid().nullable(),
    leadAdvisorId: z.uuid().nullable(),
    foundedOn: isoDate.nullable(),
    status: z.enum(TEAM_STATUSES),
  })
  .partial()
export type TeamUpdateInput = z.input<typeof teamUpdateSchema>

export const teamMoveSchema = z.object({
  phaseId: z.uuid(),
  /** Index inside the target phase (0 = top). */
  position: z.number().int().min(0),
})

/** Role of a person inside the team, e.g. "Technik". Empty means none. */
const teamMemberPosition = z
  .string()
  .trim()
  .max(80)
  .nullish()
  .transform((value) => value || null)

/** Adds a founder of the organization to a team afterwards. */
export const teamMemberAddSchema = z.object({
  userId: z.uuid(),
  position: teamMemberPosition,
})
export type TeamMemberAddInput = z.input<typeof teamMemberAddSchema>

export const teamMemberUpdateSchema = z.object({ position: teamMemberPosition })
export type TeamMemberUpdateInput = z.input<typeof teamMemberUpdateSchema>

/** Active founder of the organization who is not yet in the team. */
export interface CrmTeamMemberCandidate {
  userId: string
  name: string
  email: string
  /** Names of the teams the person already belongs to. */
  teams: string[]
}

export interface CrmTeamRow {
  id: string
  name: string
  tagline: string
  status: TeamStatus
  phaseId: string | null
  phaseName: string | null
  universityName: string | null
  leadAdvisorName: string | null
  memberCount: number
  openTaskCount: number
  createdAt: string
}

export interface CrmTeamListDto {
  items: CrmTeamRow[]
  total: number
}

export interface CrmBoardTeam {
  id: string
  name: string
  tagline: string
  status: TeamStatus
  universityName: string | null
  leadAdvisorName: string | null
  openTaskCount: number
}

export interface CrmBoardColumn {
  /** Phase id. */
  id: string
  name: string
  description: string | null
  items: CrmBoardTeam[]
}

export interface CrmBoardDto {
  columns: CrmBoardColumn[]
  /** Teams that have no phase yet. */
  unassigned: CrmBoardTeam[]
}

export interface CrmMetaDto {
  phases: Array<{ id: string; name: string }>
  universities: Array<{ id: string; name: string }>
  advisors: Array<{ id: string; name: string }>
}

// --- notes ------------------------------------------------------------------

export const noteCreateSchema = z.object({
  body: z.string().trim().min(1).max(5000),
})

export interface NoteDto {
  id: string
  teamId: string
  authorId: string | null
  authorName: string | null
  body: string
  createdAt: string
  /** Links to files elsewhere (N1), e.g. the protocol of the meeting. */
  links: LinkDto[]
}

// --- appointments -----------------------------------------------------------

const appointmentFields = {
  teamId: z.uuid().nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000),
  kind: z.enum(APPOINTMENT_KINDS),
  startsAt: isoDateTime,
  endsAt: isoDateTime.nullable(),
  location: z.string().trim().max(200),
  visibleToTeam: z.boolean(),
}

const endsAfterStart = (value: { startsAt?: string; endsAt?: string | null }) =>
  !value.startsAt || !value.endsAt || new Date(value.endsAt) > new Date(value.startsAt)

export const appointmentCreateSchema = z
  .object({
    ...appointmentFields,
    teamId: appointmentFields.teamId.default(null),
    description: appointmentFields.description.default(''),
    kind: appointmentFields.kind.default('consultation'),
    endsAt: appointmentFields.endsAt.default(null),
    location: appointmentFields.location.default(''),
    visibleToTeam: appointmentFields.visibleToTeam.default(true),
  })
  .refine(endsAfterStart, { path: ['endsAt'], message: 'end_before_start' })
export type AppointmentCreateInput = z.input<typeof appointmentCreateSchema>

export const appointmentUpdateSchema = z
  .object(appointmentFields)
  .partial()
  .refine(endsAfterStart, { path: ['endsAt'], message: 'end_before_start' })
export type AppointmentUpdateInput = z.input<typeof appointmentUpdateSchema>

export const appointmentListQuerySchema = z.object({
  /** First day (inclusive), calendar day in the platform time zone. */
  from: z.preprocess(blankToUndefined, isoDate.optional()),
  /** Last day (inclusive). */
  to: z.preprocess(blankToUndefined, isoDate.optional()),
  teamId: optionalUuid,
  limit: z.coerce.number().int().min(1).max(500).optional(),
})
export type AppointmentListQuery = z.output<typeof appointmentListQuerySchema>

export const appointmentExportQuerySchema = appointmentListQuerySchema
  .omit({ limit: true })
  .extend({ format: listExportFormatSchema })
export type AppointmentExportQuery = z.output<typeof appointmentExportQuerySchema>

export interface AppointmentDto {
  id: string
  teamId: string | null
  teamName: string | null
  title: string
  description: string
  kind: AppointmentKind
  startsAt: string
  endsAt: string | null
  location: string
  visibleToTeam: boolean
}

// --- consultation requests ---------------------------------------------------

export const consultationCreateSchema = z.object({
  teamId: z.uuid(),
  /** Topic or reason code, e.g. `funding` or a code set by the assistant. */
  reason: z.string().trim().min(1).max(100),
  summary: z.string().trim().min(1).max(4000),
})
export type ConsultationCreateInput = z.input<typeof consultationCreateSchema>

export const consultationUpdateSchema = z.object({
  status: z.enum(CONSULTATION_STATUSES),
})

export const consultationListQuerySchema = z.object({
  status: z.preprocess(blankToUndefined, z.enum(CONSULTATION_STATUSES).optional()),
  /** `true`: only requests that still need attention (open or scheduled). */
  pending: z.preprocess(blankToUndefined, z.enum(['true', 'false']).optional()),
  teamId: optionalUuid,
})

export const consultationExportQuerySchema = consultationListQuerySchema.extend({
  format: listExportFormatSchema,
})
export type ConsultationExportQuery = z.output<typeof consultationExportQuerySchema>

export interface ConsultationDto {
  id: string
  teamId: string
  teamName: string
  requestedByName: string | null
  source: ConsultationSource
  reason: string
  summary: string
  status: ConsultationStatus
  taskId: string | null
  createdAt: string
  resolvedAt: string | null
}

// --- calendar entries of other modules and the personal feed ----------------

export const calendarEntryQuerySchema = z.object({
  /** First day (inclusive). */
  from: isoDate,
  /** Last day (inclusive). */
  to: isoDate,
  teamId: optionalUuid,
})
export type CalendarEntryQuery = z.output<typeof calendarEntryQuerySchema>

/**
 * An all-day date that another module shows in the calendar (see
 * server/services/calendar-sources.ts), e.g. a deadline of a patent.
 */
export interface CalendarEntryDto {
  /** Unique across sources, e.g. `ip-deadline-<uuid>`. */
  id: string
  sourceId: string
  /** `YYYY-MM-DD` */
  date: string
  /** Text entered by the user. */
  title: string
  /** i18n key of the label in the app; receives `{ title }`. */
  labelKey: string
  /** Summary in the iCal feed (the module's own wording). */
  feedSummary: string
  /** Icon name from layers/ui/app/utils/icons.ts. */
  icon: string
  teamId: string | null
  teamName: string | null
  /** Path in the app that shows the entry. */
  to: string
  done: boolean
}

export interface CalendarFeedStatusDto {
  active: boolean
  createdAt: string | null
  lastUsedAt: string | null
}

export interface CalendarFeedCreatedDto {
  /** Subscription URL – shown once, only its hash is stored. */
  url: string
  createdAt: string
}
