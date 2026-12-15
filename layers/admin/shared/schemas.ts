import { z } from 'zod'
import type { Locale } from '../../core/shared/locale'
import { LOCALES } from '../../core/shared/locale'
import type { Role } from '../../core/shared/policy'
import { roleSchema } from '../../core/shared/schemas'
import type { InvitationState } from './invitations'

/** Zod schemas and DTOs of the administration module (client + server). */

export const MEMBER_STATUSES = ['active', 'deactivated'] as const
export type MemberStatus = (typeof MEMBER_STATUSES)[number]

export const memberUpdateSchema = z
  .object({
    role: roleSchema.optional(),
    status: z.enum(MEMBER_STATUSES).optional(),
  })
  .refine((value) => value.role !== undefined || value.status !== undefined, {
    message: 'role or status is required',
  })
export type MemberUpdateInput = z.output<typeof memberUpdateSchema>

export const invitationCreateSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  role: roleSchema,
  /** Only for founders: the team they join when they accept. */
  teamId: z.uuid().nullable().default(null),
  /** Language of the e-mail and the new account (M7); default: the organization's. */
  locale: z.enum(LOCALES).optional(),
})
export type InvitationCreateInput = z.output<typeof invitationCreateSchema>

/** Name and password are only required when the account does not exist yet. */
export const invitationAcceptSchema = z.object({
  name: z.string().trim().max(120).default(''),
  password: z.string().max(128).default(''),
})
export type InvitationAcceptInput = z.output<typeof invitationAcceptSchema>

export const brandingUpdateSchema = z.object({
  /** `#rrggbb` or `null` for the platform default. */
  primaryColor: z.string().trim().max(20).nullable(),
  imprint: z.string().max(20_000),
  privacyPolicy: z.string().max(50_000),
})
export type BrandingUpdateInput = z.output<typeof brandingUpdateSchema>

export const moduleToggleSchema = z.object({ enabled: z.boolean() })

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})
export const AUDIT_PAGE_SIZE = 25

export interface MemberDto {
  /** Membership id (not the user id). */
  id: string
  userId: string
  name: string
  email: string
  role: Role
  status: MemberStatus
  teams: Array<{ id: string; name: string }>
  joinedAt: string
  isSelf: boolean
}

export interface InvitationDto {
  id: string
  email: string
  role: Role
  teamId: string | null
  teamName: string | null
  state: InvitationState
  expiresAt: string
  createdAt: string
  invitedByName: string | null
  /** Language of the invitation e-mail (M7). */
  locale: Locale
}

export interface InvitationCreatedDto {
  invitation: InvitationDto
  /** Shown once so the link can be passed on when e-mail is not configured. */
  link: string
  mailSent: boolean
}

export interface InvitationInfoDto {
  organizationName: string
  email: string
  role: Role
  userExists: boolean
}

export interface BrandingDto {
  primaryColor: string | null
  imprint: string
  privacyPolicy: string
  hasLogo: boolean
  version: string
}

export interface ModuleStateDto {
  id: string
  nameKey: string
  descriptionKey: string
  status: 'active' | 'planned'
  plannedSession: number | null
  toggleable: boolean
  enabled: boolean
  /** Switched on per founding team (M15). */
  teamToggleable: boolean
  /** Teams the module is switched on for; empty when not switched per team. */
  teamIds: string[]
}

export interface AuditEntryDto {
  id: string
  createdAt: string
  actorName: string | null
  action: string
  entityType: string | null
  entityId: string | null
  /** Name of the team the entry is about, while the team exists. */
  teamName: string | null
  meta: Record<string, unknown>
}

export interface AuditPageDto {
  items: AuditEntryDto[]
  total: number
  page: number
  pageSize: number
}

// --- support phases (B8) ------------------------------------------------------

export const MAX_PHASES = 12

/**
 * All support phases at once, in order: entries with an `id` are kept
 * (renamed, moved), new ones are created, missing ones are removed – which
 * is refused while teams are in them.
 */
export const phasesUpdateSchema = z.object({
  phases: z
    .array(z.object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(60) }))
    .min(1)
    .max(MAX_PHASES)
    .refine(
      (phases) =>
        new Set(phases.map((phase) => phase.name.toLocaleLowerCase('de'))).size === phases.length,
      { message: 'duplicate_name' },
    )
    .refine(
      (phases) => {
        const ids = phases.flatMap((phase) => (phase.id ? [phase.id] : []))
        return new Set(ids).size === ids.length
      },
      { message: 'duplicate_id' },
    ),
})
export type PhasesUpdateInput = z.input<typeof phasesUpdateSchema>

export interface AdminPhaseDto {
  id: string
  name: string
  position: number
  teamCount: number
}

/** Result of removing a person from the organization (I9). */
export interface MemberRemovalDto {
  deleted: number
  anonymized: number
  /** The person belonged to no other organization: the account is gone, too. */
  accountDeleted: boolean
}
