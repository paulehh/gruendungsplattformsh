import { taskUpdateSchema } from '../../../shared/schemas'
import { updateTask } from '../../services/tasks'

export default defineApiHandler({ access: 'core.task.update' }, async ({ event, ctx, db }) => {
  const input = await parseBody(event, taskUpdateSchema)
  return updateTask(db, ctx, uuidParam(event, 'id'), input)
})
