import { taskCreateSchema } from '../../../shared/schemas'
import { createTask } from '../../services/tasks'

export default defineApiHandler({ access: 'core.task.create' }, async ({ event, ctx, db }) => {
  const input = await parseBody(event, taskCreateSchema)
  setResponseStatus(event, 201)
  return createTask(db, ctx, input)
})
