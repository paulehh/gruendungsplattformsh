import { eq } from 'drizzle-orm'
import { buildThemeCss } from '../../../shared/theme'
import { organizationBranding } from '../../db/schema'

/**
 * Organization theme as a stylesheet (design tokens derived from the primary
 * color). Signed-out visitors get the platform default.
 */
export default defineEventHandler(async (event) => {
  const ctx = await resolveContext(event)
  let primaryColor: string | null = null
  if (ctx) {
    const [branding] = await withTenant(ctx.scope, (db) =>
      db
        .select({ primaryColor: organizationBranding.primaryColor })
        .from(organizationBranding)
        .where(eq(organizationBranding.organizationId, ctx.organization.id)),
    )
    primaryColor = branding?.primaryColor ?? null
  }
  setResponseHeaders(event, {
    'Content-Type': 'text/css; charset=utf-8',
    'Cache-Control': 'private, no-cache',
  })
  return buildThemeCss(primaryColor)
})
