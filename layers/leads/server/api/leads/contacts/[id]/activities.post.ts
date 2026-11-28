import { activityCreateSchema } from '../../../../../shared/schemas'
import { addActivity } from '../../../../services/activities'

export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.manage' },
  async ({ event, ctx, db }) => {
    const activity = await addActivity(
      db,
      ctx,
      uuidParam(event, 'id'),
      await parseBody(event, activityCreateSchema),
    )
    setResponseStatus(event, 201)
    return activity
  },
)
