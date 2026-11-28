import { deleteRight } from '../../../../services/rights'

/** Deletes the right; its files are removed from the storage after the commit. */
export default defineContextHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx }) => {
    const fileKeys = await withTenant(ctx.scope, (db) =>
      deleteRight(db, ctx, uuidParam(event, 'id')),
    )
    for (const key of fileKeys) {
      await deleteFile(ctx.organization.id, key).catch(() =>
        logger.warn('ip.document.file_not_deleted', { organizationId: ctx.organization.id }),
      )
    }
    setResponseStatus(event, 204)
    return null
  },
)
