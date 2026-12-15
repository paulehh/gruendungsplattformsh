import { z } from 'zod'
import type { LinkDto } from './links'
import { LOCALES } from './locale'
import { ROLES } from './policy'

/** Zod schemas shared by client forms and server handlers. */

export const TASK_STATUSES = ['open', 'in_progress', 'done', 'cancelled'] as const
export const TASK_KINDS = ['task', 'milestone', 'consultation'] as const
export const TASK_AUDIENCES = ['team', 'advisors'] as const
export const TEAM_STATUSES = ['active', 'paused', 'archived'] as const

export type TaskStatus = (typeof TASK_STATUSES)[number]
export type TaskKind = (typeof TASK_KINDS)[number]
export type TaskAudience = (typeof TASK_AUDIENCES)[number]
export type TeamStatus = (typeof TEAM_STATUSES)[number]

const isoDate = z.iso.date()

export const taskCreateSchema = z.object({
  teamId: z.uuid().nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).default(''),
  kind: z.enum(TASK_KINDS).default('task'),
  audience: z.enum(TASK_AUDIENCES).default('team'),
  dueDate: isoDate.nullable().default(null),
})
export type TaskCreateInput = z.input<typeof taskCreateSchema>

export const taskUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000),
    status: z.enum(TASK_STATUSES),
    dueDate: isoDate.nullable(),
  })
  .partial()
export type TaskUpdateInput = z.input<typeof taskUpdateSchema>

export const taskListQuerySchema = z.object({
  teamId: z.uuid().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  open: z.enum(['true', 'false']).optional(),
})

export const roleSchema = z.enum(ROLES)

/** Password rules – the same for invitations, reset, change and Better Auth itself. */
export const MIN_PASSWORD_LENGTH = 10
export const MAX_PASSWORD_LENGTH = 128

export const passwordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH)

/** Own account (`/konto`): the display name is the only field a person edits there. */
export const accountUpdateSchema = z.object({ name: z.string().trim().min(1).max(120) })
export type AccountUpdateInput = z.output<typeof accountUpdateSchema>

/** Language of the own account (M7). */
export const accountLocaleSchema = z.object({ locale: z.enum(LOCALES) })

export interface AccountDto {
  name: string
  email: string
  /** `false` for accounts that only sign in through single sign-on. */
  hasPassword: boolean
  /** Two-factor sign-in with an authenticator app is on (I5). */
  twoFactorEnabled: boolean
}

export interface TaskDto {
  id: string
  teamId: string | null
  teamName: string | null
  title: string
  description: string
  kind: TaskKind
  audience: TaskAudience
  status: TaskStatus
  dueDate: string | null
  sourceType: string | null
  createdAt: string
  completedAt: string | null
  /** Links to files elsewhere (N1), oldest first. */
  links: LinkDto[]
}

export interface TeamSummaryDto {
  id: string
  name: string
  tagline: string
  status: TeamStatus
  phaseId: string | null
  phaseName: string | null
  universityName: string | null
}

/** A module switched on or off for one founding team (M15). */
export interface TeamModuleDto {
  id: string
  nameKey: string
  descriptionKey: string
  enabled: boolean
}

export const teamModuleToggleSchema = z.object({ enabled: z.boolean() })

export interface TeamDetailDto extends TeamSummaryDto {
  description: string
  universityId: string | null
  leadAdvisorId: string | null
  leadAdvisorName: string | null
  foundedOn: string | null
  createdAt: string
  members: Array<{ userId: string; name: string; email: string; position: string | null }>
}
