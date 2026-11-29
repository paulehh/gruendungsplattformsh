import { accountUpdateSchema } from '../../../shared/schemas'
import { updateAccount } from '../../services/account'

/** Changes the display name of the signed-in person. */
export default defineContextHandler({ access: 'core.account.manage' }, async ({ event, ctx }) =>
  updateAccount(useDb(), ctx, await parseBody(event, accountUpdateSchema)),
)
