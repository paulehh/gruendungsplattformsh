import { taskListQuerySchema } from '../../../shared/schemas'
import { listTasks } from '../../services/tasks'

export default defineApiHandler({ access: 'core.task.read' }, ({ event, ctx, db }) => {
  const query = parseQuery(event, taskListQuerySchema)
  return listTasks(db, ctx, {
    teamId: query.teamId,
    status: query.status,
    open: query.open === 'true',
  })
})
