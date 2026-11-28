import { eq } from 'drizzle-orm'
import { notFound } from '../../../shared/errors'
import { organizationBranding } from '../../db/schema'

/** Logo of the caller's organization. */
export default defineApiHandler({}, async ({ event, ctx, db }) => {
  const [branding] = await db
    .select({ logoKey: organizationBranding.logoKey, logoMime: organizationBranding.logoMime })
    .from(organizationBranding)
    .where(eq(organizationBranding.organizationId, ctx.organization.id))
  if (!branding?.logoKey) throw notFound()
  const file = await getFile(ctx.organization.id, branding.logoKey)
  if (!file) throw notFound()
  setResponseHeaders(event, {
    'Content-Type': branding.logoMime ?? 'application/octet-stream',
    'Cache-Control': 'private, max-age=3600',
  })
  return file
})
