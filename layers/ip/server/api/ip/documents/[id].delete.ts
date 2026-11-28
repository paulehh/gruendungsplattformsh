import { deleteDocument } from '../../../services/documents'

export default defineContextHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx }) => {
    const fileKey = await withTenant(ctx.scope, (db) =>
      deleteDocument(db, ctx, uuidParam(event, 'id')),
    )
    await deleteFile(ctx.organization.id, fileKey).catch(() =>
      logger.warn('ip.document.file_not_deleted', { organizationId: ctx.organization.id }),
    )
    setResponseStatus(event, 204)
    return null
  },
)
