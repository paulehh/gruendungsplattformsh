import { z } from 'zod'
import { isDayKey } from '../../core/shared/time'
import type { IpRightKind, IpRightStatus } from './rights'
import {
  DEFAULT_REMINDER_DAYS,
  IP_RIGHT_KINDS,
  IP_RIGHT_STATUSES,
  REMINDER_DAY_OPTIONS,
} from './rights'

/** Zod schemas and DTO types of the IP module, shared by client and server. */

/** Query strings and cleared fields send "" – treat that as "not set". */
const blankToUndefined = (value: unknown) => (value === '' ? undefined : value)
const blankToNull = (value: unknown) => (value === '' ? null : value)

const day = z.string().refine(isDayKey, { message: 'invalid_date' })
const optionalDay = z.preprocess(blankToNull, day.nullable())
const optionalUuid = z.preprocess(blankToUndefined, z.uuid().optional())

const reminderDays = z
  .array(z.union(REMINDER_DAY_OPTIONS.map((days) => z.literal(days))))
  .max(REMINDER_DAY_OPTIONS.length)
  .transform((days) => REMINDER_DAY_OPTIONS.filter((option) => days.includes(option)))

export const IP_PAGE_SIZE = 25

// --- rights -----------------------------------------------------------------

const rightFields = {
  kind: z.enum(IP_RIGHT_KINDS),
  title: z.string().trim().min(1).max(200),
  status: z.enum(IP_RIGHT_STATUSES),
  applicant: z.string().trim().max(200),
  office: z.string().trim().max(100),
  applicationNumber: z.string().trim().max(100),
  filingDate: optionalDay,
  priorityDate: optionalDay,
  publicationDate: optionalDay,
  grantDate: optionalDay,
  /** Euros; `null` = not recorded. */
  costsTotal: z.preprocess(blankToNull, z.number().min(0).max(9_999_999_999).nullable()),
  notes: z.string().trim().max(10_000),
  ftoNotes: z.string().trim().max(20_000),
}

export const rightCreateSchema = z.object({
  teamId: z.uuid(),
  kind: rightFields.kind,
  title: rightFields.title,
  status: rightFields.status.default('idea'),
})
export type RightCreateInput = z.input<typeof rightCreateSchema>

export const rightUpdateSchema = z.object(rightFields).partial()
export type RightUpdateInput = z.input<typeof rightUpdateSchema>

export const rightListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  teamId: optionalUuid,
  kind: z.preprocess(blankToUndefined, z.enum(IP_RIGHT_KINDS).optional()),
  status: z.preprocess(blankToUndefined, z.enum(IP_RIGHT_STATUSES).optional()),
  q: z.preprocess(blankToUndefined, z.string().trim().max(100).optional()),
})
export type RightListQuery = z.output<typeof rightListQuerySchema>

// --- deadlines --------------------------------------------------------------

export const deadlineCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueDate: day,
  note: z.string().trim().max(2000).default(''),
  reminderDays: reminderDays.default([...DEFAULT_REMINDER_DAYS]),
})
export type DeadlineCreateInput = z.input<typeof deadlineCreateSchema>

export const deadlineUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    dueDate: day,
    note: z.string().trim().max(2000),
    reminderDays,
    done: z.boolean(),
  })
  .partial()
export type DeadlineUpdateInput = z.input<typeof deadlineUpdateSchema>

export const upcomingQuerySchema = z.object({
  teamId: optionalUuid,
  /** Look this many days ahead (overdue deadlines are always included). */
  days: z.coerce.number().int().min(1).max(730).default(90),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})
export type UpcomingQuery = z.output<typeof upcomingQuerySchema>

// --- DTOs -------------------------------------------------------------------

export interface IpDeadlineDto {
  id: string
  rightId: string
  title: string
  dueDate: string
  note: string
  reminderDays: number[]
  done: boolean
  doneAt: string | null
}

export interface IpDocumentDto {
  id: string
  name: string
  mime: string
  sizeBytes: number
  uploadedAt: string
  uploadedByName: string | null
}

export interface IpRightSummaryDto {
  id: string
  teamId: string
  teamName: string
  kind: IpRightKind
  title: string
  status: IpRightStatus
  office: string
  applicationNumber: string
  filingDate: string | null
  nextDeadline: { id: string; title: string; dueDate: string } | null
  openDeadlineCount: number
  documentCount: number
  updatedAt: string
}

export interface IpRightPageDto {
  items: IpRightSummaryDto[]
  total: number
  page: number
  pageSize: number
}

export interface IpRightDto {
  id: string
  teamId: string
  teamName: string
  kind: IpRightKind
  title: string
  status: IpRightStatus
  applicant: string
  office: string
  applicationNumber: string
  filingDate: string | null
  priorityDate: string | null
  publicationDate: string | null
  grantDate: string | null
  /** Decimal string with two places, e.g. "1250.00". */
  costsTotal: string | null
  notes: string
  ftoNotes: string
  createdAt: string
  updatedAt: string
  deadlines: IpDeadlineDto[]
  documents: IpDocumentDto[]
}

export interface IpUpcomingDeadlineDto {
  id: string
  rightId: string
  rightTitle: string
  rightKind: IpRightKind
  teamId: string
  teamName: string
  title: string
  dueDate: string
  done: boolean
}

export interface IpTeamDto {
  team: { id: string; name: string }
  rights: IpRightSummaryDto[]
  deadlines: IpUpcomingDeadlineDto[]
}

/** Short summary per kind for the readiness dimension "IP". */
export interface IpStatusSummary {
  total: number
  active: number
  byKind: Partial<Record<IpRightKind, number>>
  nextDeadline: { title: string; dueDate: string } | null
}
