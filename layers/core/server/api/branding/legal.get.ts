import { eq } from 'drizzle-orm'
import { organizationBranding } from '../../db/schema'

/** Imprint and privacy policy of the caller's organization. */
export default defineEventHandler(async (event) => {
  const ctx = await resolveContext(event)
  if (!ctx) return { organizationName: null, imprint: '', privacyPolicy: '' }
  const [branding] = await withTenant(ctx.scope, (db) =>
    db
      .select({
        imprint: organizationBranding.imprint,
        privacyPolicy: organizationBranding.privacyPolicy,
      })
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, ctx.organization.id)),
  )
  return {
    organizationName: ctx.organization.name,
    imprint: branding?.imprint ?? '',
    privacyPolicy: branding?.privacyPolicy ?? '',
  }
})
