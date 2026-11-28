import { eq } from 'drizzle-orm'
import type { SessionData } from '../../shared/session'
import { organizationBranding } from '../db/schema'

/** Session summary for the client. `null` when nobody is signed in. */
export default defineEventHandler(async (event): Promise<SessionData | null> => {
  const ctx = await resolveContext(event)
  if (!ctx) return null

  const [branding] = await withTenant(ctx.scope, (db) =>
    db
      .select({
        primaryColor: organizationBranding.primaryColor,
        logoKey: organizationBranding.logoKey,
        updatedAt: organizationBranding.updatedAt,
      })
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, ctx.organization.id)),
  )

  return {
    user: ctx.user,
    organization: ctx.organization,
    role: ctx.actor.role,
    teams: ctx.teams,
    enabledModules: [...ctx.enabledModules],
    branding: {
      primaryColor: branding?.primaryColor ?? null,
      hasLogo: Boolean(branding?.logoKey),
      version: String(branding?.updatedAt?.getTime() ?? 0),
    },
  }
})
