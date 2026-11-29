import { z } from 'zod'
import { notFound } from '../../../shared/errors'
import { useEnv } from '../../env'
import { canSwitchTo } from '../../services/account'

const bodySchema = z.object({ organizationId: z.uuid() })

/**
 * Switches the organization of the signed-in person (I7). The cookie is only
 * a preference: every request checks the membership again (`buildContext`).
 */
export default defineContextHandler({ access: 'core.account.manage' }, async ({ event, ctx }) => {
  const { organizationId } = await parseBody(event, bodySchema)
  if (!(await canSwitchTo(useDb(), ctx.user.id, organizationId))) {
    throw notFound('organization_not_found')
  }
  setCookie(event, ORG_COOKIE, organizationId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: useEnv().APP_URL.startsWith('https://'),
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
  logger.info('account.organization_switched', { userId: ctx.user.id, organizationId })
  return { organizationId }
})
