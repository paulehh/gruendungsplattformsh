import { digestSubscriptionSchema } from '../../../../shared/digest'
import { setDigestSubscription } from '../../../services/digest'

/** Subscribes to or opts out of the weekly digest e-mail. */
export default defineApiHandler(
  { module: 'crm', access: 'crm.digest.read' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, digestSubscriptionSchema)
    return setDigestSubscription(db, ctx, input.subscribed)
  },
)
