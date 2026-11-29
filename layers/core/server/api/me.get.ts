import { eq } from 'drizzle-orm'
import type { SessionData } from '../../shared/session'
import { organizationBranding } from '../db/schema'
import { listOwnOrganizations } from '../services/account'

/** Session summary for the client. `null` when nobody is signed in. */
export default defineEventHandler(async (event): Promise<SessionData | null> => {
  const ctx = await resolveContext(event)
  if (!ctx) return null

  const { branding, organizations } = await withTenant(ctx.scope, async (db) => {
    const [row] = await db
      .select({
        primaryColor: organizationBranding.primaryColor,
        logoKey: organizationBranding.logoKey,
        updatedAt: organizationBranding.updatedAt,
      })
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, ctx.organization.id))
    return { branding: row, organizations: await listOwnOrganizations(db) }
  })

  return {
    user: ctx.user,
    organization: ctx.organization,
    role: ctx.actor.role,
    teams: ctx.teams,
    organizations,
    enabledModules: [...ctx.enabledModules],
    branding: {
      primaryColor: branding?.primaryColor ?? null,
      hasLogo: Boolean(branding?.logoKey),
      version: String(branding?.updatedAt?.getTime() ?? 0),
    },
  }
})
