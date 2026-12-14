import { and, asc, eq, sql } from 'drizzle-orm'
import type { Locale } from '../../shared/locale'
import { DEFAULT_LOCALE, isLocale } from '../../shared/locale'
import type { Role } from '../../shared/policy'
import type { AccountDto, AccountUpdateInput } from '../../shared/schemas'
import type { OrganizationChoice } from '../../shared/session'
import type { Database, Queryable, Tx } from '../db/client'
import { withTenant, withUser } from '../db/client'
import { account, membership, organization, user } from '../db/schema'
import type { RequestContext } from './context'

/**
 * The signed-in person's own account. Works on the global identity tables
 * (no organization) – only ever for `ctx.user.id`. Explicit imports only.
 */
export async function getAccount(db: Queryable, ctx: RequestContext): Promise<AccountDto> {
  ctx.authorize('core.account.manage')
  const [row] = await db
    .select({ name: user.name, email: user.email, twoFactorEnabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, ctx.user.id))
  if (!row) throw new Error('account of the signed-in user is missing')
  const [credential] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, ctx.user.id), eq(account.providerId, 'credential')))
  return {
    name: row.name,
    email: row.email,
    hasPassword: Boolean(credential),
    twoFactorEnabled: row.twoFactorEnabled,
  }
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

/**
 * Sets the language of the signed-in person's own account (M7) – interface,
 * e-mails, assistant. Only ever called with the id from the session; also
 * for platform operators without a membership.
 */
export async function saveOwnLocale(db: Queryable, userId: string, locale: Locale): Promise<void> {
  await db.update(user).set({ locale }).where(eq(user.id, userId))
}

/**
 * Language of a person outside a request (e-mails without an organization,
 * e.g. the password reset): their own choice, else the default of the
 * organization they joined first, else German.
 */
export async function localeOfUser(db: Database, userId: string): Promise<Locale> {
  const found = await withUser(db, userId, async (tx) => ({
    own: (await tx.select({ locale: user.locale }).from(user).where(eq(user.id, userId)))[0]
      ?.locale,
    first: (
      await tx
        .select({ organizationId: membership.organizationId })
        .from(membership)
        .where(and(eq(membership.userId, userId), eq(membership.status, 'active')))
        .orderBy(asc(membership.createdAt))
        .limit(1)
    )[0]?.organizationId,
  }))
  if (isLocale(found.own)) return found.own
  if (!found.first) return DEFAULT_LOCALE
  const [org] = await withTenant(db, { organizationId: found.first, userId }, (tx) =>
    tx
      .select({ locale: organization.defaultLocale })
      .from(organization)
      .where(eq(organization.id, found.first!)),
  )
  return isLocale(org?.locale) ? org.locale : DEFAULT_LOCALE
}

/**
 * Organizations in which the person of the current transaction (`app.user_id`)
 * has an active membership. Row level security hides the names of other
 * organizations, so this reads them through `app_user_organizations()`
 * (0014_user_organizations.sql), which only ever answers for that person.
 */
export async function listOwnOrganizations(tx: Tx): Promise<OrganizationChoice[]> {
  const result = await tx.execute<{ id: string; name: string; role: Role }>(
    sql`select id, name, role from app_user_organizations()`,
  )
  return result.rows.map((row) => ({ id: row.id, name: row.name, role: row.role }))
}

/** Checks that a person may switch to an organization (active membership). */
export async function canSwitchTo(
  db: Database,
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const organizations = await withUser(db, userId, listOwnOrganizations)
  return organizations.some((organization) => organization.id === organizationId)
}
