import { getAccount } from '../../services/account'

/** The signed-in person's own account (name, e-mail, sign-in methods). */
export default defineContextHandler({ access: 'core.account.manage' }, ({ ctx }) =>
  getAccount(useDb(), ctx),
)
