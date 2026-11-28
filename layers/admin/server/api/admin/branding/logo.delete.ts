import { removeLogo } from '../../../services/branding'

export default defineContextHandler(
  { module: 'admin', access: 'admin.branding.manage' },
  async ({ ctx }) => {
    const result = await withTenant(ctx.scope, (db) => removeLogo(db, ctx))
    if (result.previousKey) {
      await deleteFile(ctx.organization.id, result.previousKey).catch(() =>
        logger.warn('admin.branding.old_logo_not_deleted', { organizationId: ctx.organization.id }),
      )
    }
    return result.branding
  },
)
