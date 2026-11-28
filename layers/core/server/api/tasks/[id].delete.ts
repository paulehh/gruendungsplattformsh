import { deleteTask } from '../../services/tasks'

export default defineApiHandler({ access: 'core.task.delete' }, async ({ event, ctx, db }) => {
  await deleteTask(db, ctx, uuidParam(event, 'id'))
  return { ok: true }
})
