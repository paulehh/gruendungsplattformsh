import { and, eq } from 'drizzle-orm'
import type { AccountDto, AccountUpdateInput } from '../../shared/schemas'
import type { Queryable } from '../db/client'
import { account, user } from '../db/schema'
import type { RequestContext } from './context'

/**
 * The signed-in person's own account. Works on the global identity tables
 * (no organization) – only ever for `ctx.user.id`. Explicit imports only.
 */
export async function getAccount(db: Queryable, ctx: RequestContext): Promise<AccountDto> {
  ctx.authorize('core.account.manage')
  const [row] = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, ctx.user.id))
  if (!row) throw new Error('account of the signed-in user is missing')
  const [credential] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, ctx.user.id), eq(account.providerId, 'credential')))
  return { name: row.name, email: row.email, hasPassword: Boolean(credential) }
}

/**
 * Changes the display name. Better Auth's own `/update-user` is switched off
 * (it would also accept an image URL, which the browser would then load).
 */
export async function updateAccount(
  db: Queryable,
  ctx: RequestContext,
  input: AccountUpdateInput,
): Promise<AccountDto> {
  ctx.authorize('core.account.manage')
  await db.update(user).set({ name: input.name }).where(eq(user.id, ctx.user.id))
  return getAccount(db, ctx)
}
