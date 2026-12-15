import { linkCreateSchema } from '../../../../../shared/links'
import { addTaskLink } from '../../../../services/tasks'

/** Adds a link to a file to a task (N1). */
export default defineApiHandler({ access: 'core.task.update' }, async ({ event, ctx, db }) => {
  const input = await parseBody(event, linkCreateSchema)
  return addTaskLink(db, ctx, uuidParam(event, 'id'), input)
})
