import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../shared/demo'
import { useEnv } from '../env'

/** Demo logins for the prototype. Empty unless DEMO_MODE=true. */
export default defineEventHandler(() => {
  if (!useEnv().DEMO_MODE) return { enabled: false, password: null, accounts: [] }
  return { enabled: true, password: DEMO_PASSWORD, accounts: DEMO_ACCOUNTS }
})
