import { eq } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { organization, organizationBranding } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { checkPrimaryColor, isHexColor } from '../../../core/shared/color'
import { invalid } from '../../../core/shared/errors'
import type { Locale } from '../../../core/shared/locale'
import type { LogoMimeType } from '../../shared/images'
import type { BrandingDto, BrandingUpdateInput } from '../../shared/schemas'
import { recordAudit } from '../../../core/server/services/audit'

type BrandingRow = typeof organizationBranding.$inferSelect

function toDto(row: BrandingRow | undefined): BrandingDto {
  return {
    primaryColor: row?.primaryColor ?? null,
    imprint: row?.imprint ?? '',
    privacyPolicy: row?.privacyPolicy ?? '',
    hasLogo: Boolean(row?.logoKey),
    version: String(row?.updatedAt?.getTime() ?? 0),
  }
}

async function loadBranding(db: Tx, organizationId: string): Promise<BrandingRow | undefined> {
  const [row] = await db
    .select()
    .from(organizationBranding)
    .where(eq(organizationBranding.organizationId, organizationId))
  return row
}

/**
 * Insert-or-update of the single branding row. `updatedAt` is always set: the
 * client uses it as cache buster for the theme stylesheet and the logo.
 */
async function saveBranding(
  db: Tx,
  organizationId: string,
  values: Partial<Omit<BrandingRow, 'organizationId' | 'updatedAt'>>,
): Promise<BrandingRow> {
  const updatedAt = new Date()
  const [row] = await db
    .insert(organizationBranding)
    .values({ organizationId, ...values, updatedAt })
    .onConflictDoUpdate({
      target: organizationBranding.organizationId,
      set: { ...values, updatedAt },
    })
    .returning()
  return row!
}

export async function getBranding(db: Tx, ctx: RequestContext): Promise<BrandingDto> {
  ctx.authorize('admin.branding.manage')
  return toDto(await loadBranding(db, ctx.organization.id))
}

/** Normalizes and validates a primary color (`null` = platform default). */
export function validatePrimaryColor(value: string | null): string | null {
  if (value === null || value.trim() === '') return null
  const color = value.trim().toLowerCase()
  if (!isHexColor(color)) throw invalid('invalid_color')
  // Links and buttons use this color on white: it needs AA contrast (4.5:1).
  if (!checkPrimaryColor(color).valid) throw invalid('low_contrast')
  return color
}

export async function updateBranding(
  db: Tx,
  ctx: RequestContext,
  input: BrandingUpdateInput,
): Promise<BrandingDto> {
  ctx.authorize('admin.branding.manage')
  const organizationId = ctx.organization.id
  const primaryColor = validatePrimaryColor(input.primaryColor)

  const before = await loadBranding(db, organizationId)
  const row = await saveBranding(db, organizationId, {
    primaryColor,
    imprint: input.imprint,
    privacyPolicy: input.privacyPolicy,
  })

  const changed = [
    (before?.primaryColor ?? null) !== primaryColor && 'primaryColor',
    (before?.imprint ?? '') !== input.imprint && 'imprint',
    (before?.privacyPolicy ?? '') !== input.privacyPolicy && 'privacyPolicy',
  ].filter(Boolean)
  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: 'admin.branding.updated',
    entityType: 'organization',
    entityId: organizationId,
    meta: { changed },
  })
  return toDto(row)
}

/**
 * Default language of the organization (M7): for members without an own
 * choice and as the preset of new invitations. Contents are not translated.
 */
export async function updateDefaultLocale(
  db: Tx,
  ctx: RequestContext,
  locale: Locale,
): Promise<{ defaultLocale: Locale }> {
  ctx.authorize('admin.branding.manage')
  const organizationId = ctx.organization.id
  await db
    .update(organization)
    .set({ defaultLocale: locale })
    .where(eq(organization.id, organizationId))
  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: 'admin.organization.locale_changed',
    entityType: 'organization',
    entityId: organizationId,
    meta: { from: ctx.organization.defaultLocale, to: locale },
  })
  return { defaultLocale: locale }
}

/**
 * Points the organization to a new logo file. Returns the previous storage
 * key so the caller can delete the old file after the transaction.
 */
export async function setLogo(
  db: Tx,
  ctx: RequestContext,
  logo: { key: string; mime: LogoMimeType },
): Promise<{ branding: BrandingDto; previousKey: string | null }> {
  ctx.authorize('admin.branding.manage')
  const organizationId = ctx.organization.id
  const before = await loadBranding(db, organizationId)
  const row = await saveBranding(db, organizationId, { logoKey: logo.key, logoMime: logo.mime })
  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: 'admin.branding.logo_updated',
    entityType: 'organization',
    entityId: organizationId,
    meta: { mime: logo.mime },
  })
  return { branding: toDto(row), previousKey: before?.logoKey ?? null }
}

export async function removeLogo(
  db: Tx,
  ctx: RequestContext,
): Promise<{ branding: BrandingDto; previousKey: string | null }> {
  ctx.authorize('admin.branding.manage')
  const organizationId = ctx.organization.id
  const before = await loadBranding(db, organizationId)
  if (!before?.logoKey) return { branding: toDto(before), previousKey: null }
  const row = await saveBranding(db, organizationId, { logoKey: null, logoMime: null })
  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: 'admin.branding.logo_removed',
    entityType: 'organization',
    entityId: organizationId,
  })
  return { branding: toDto(row), previousKey: before.logoKey }
}
