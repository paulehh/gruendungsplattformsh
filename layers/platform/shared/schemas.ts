import { z } from 'zod'
import { LOCALES } from '../../core/shared/locale'

/** Short machine name of an organization: lower case letters, digits and hyphens. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Suggests a slug for an organization name (`Gründungszentrum Süd` → `gruendungszentrum-sued`). */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '')
}

export const organizationNameSchema = z.string().trim().min(2).max(120)

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email())

export const organizationCreateSchema = z.object({
  name: organizationNameSchema,
  slug: z.string().trim().min(2).max(48).regex(SLUG_PATTERN),
  adminEmail: emailSchema,
  /** Default language of the organization and of the first invitation (M7). */
  defaultLocale: z.enum(LOCALES).default('de'),
})
export type OrganizationCreateInput = z.infer<typeof organizationCreateSchema>

export const organizationRenameSchema = z.object({ name: organizationNameSchema })

export const adminInvitationSchema = z.object({ email: emailSchema })

export const organizationDeleteSchema = z.object({
  /** The current name, typed by the operator as confirmation. */
  confirmName: z.string().trim().min(1).max(120),
})

/** An organization in the list of the platform operators – counts only, no people. */
export interface PlatformOrganizationDto {
  id: string
  slug: string
  name: string
  createdAt: string
  members: number
  admins: number
  teams: number
  openAdminInvitations: number
}

export interface PlatformSessionDto {
  name: string
  email: string
  twoFactorEnabled: boolean
  hasPassword: boolean
}

export interface PlatformAuditEntryDto {
  id: string
  action: string
  actorName: string | null
  /** `null` once the organization was deleted. */
  organizationName: string | null
  targetOrganizationId: string | null
  createdAt: string
}

export interface OrganizationCreatedDto {
  organization: PlatformOrganizationDto
  /** Invitation link for the first admin – shown when no e-mail went out. */
  invitationLink: string
  mailSent: boolean
}

export interface AdminInvitedDto {
  invitationLink: string
  mailSent: boolean
}

export interface OrganizationDeletedDto {
  /** Accounts deleted because the people belonged to no other organization. */
  accountsDeleted: number
}

/** Maintenance mode on or off (M14). */
export const maintenanceSchema = z.object({ enabled: z.boolean() })

export interface MaintenanceDto {
  maintenance: boolean
  since: string | null
}

/** Public state of the platform (M14). */
export interface PlatformStateDto {
  maintenance: boolean
  /** A complete backup can be restored here (one-time code set, no accounts yet). */
  importAvailable: boolean
}

/** Minimum length of the passphrase that encrypts the complete backup. */
export const MIGRATION_PASSPHRASE_MIN = 12
