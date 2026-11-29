import { deleteTeam } from '../../services/team-deletion'

/**
 * Deletes an archived team with all data (admins only). Files are removed from
 * the storage after the commit; a file that cannot be removed is logged.
 */
export default defineContextHandler({ access: 'core.team.delete' }, async ({ event, ctx }) => {
  const fileKeys = await withTenant(ctx.scope, (db) => deleteTeam(db, ctx, uuidParam(event, 'id')))
  for (const key of fileKeys) {
    await deleteFile(ctx.organization.id, key).catch(() =>
      logger.warn('core.team.file_not_deleted', { organizationId: ctx.organization.id }),
    )
  }
  setResponseStatus(event, 204)
  return null
})
