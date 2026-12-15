import { removeTaskLink } from '../../../../services/tasks'

export default defineApiHandler({ access: 'core.task.update' }, async ({ event, ctx, db }) => {
  await removeTaskLink(db, ctx, uuidParam(event, 'id'), uuidParam(event, 'linkId'))
  return { ok: true }
})
