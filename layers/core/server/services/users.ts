import { createHash, randomBytes } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { eq } from 'drizzle-orm'
import type { Queryable } from '../db/client'
import { account, user } from '../db/schema'

/**
 * Identity helpers that work on the global Better Auth tables. Explicit
 * imports only – also used by the seed script.
 */

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export async function findUserByEmail(db: Queryable, email: string) {
  const [row] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, normalizeEmail(email)))
  return row ?? null
}

/** Creates a user with an e-mail/password credential (Better Auth format). */
export async function createUserWithPassword(
  db: Queryable,
  input: { email: string; name: string; password: string },
): Promise<{ id: string; name: string; email: string }> {
  const email = normalizeEmail(input.email)
  const [created] = await db
    .insert(user)
    .values({ email, name: input.name.trim(), emailVerified: true })
    .returning({ id: user.id, name: user.name, email: user.email })
  await db.insert(account).values({
    userId: created!.id,
    providerId: 'credential',
    accountId: created!.id,
    password: await hashPassword(input.password),
  })
  return created!
}

/** Random URL-safe token; only its hash is stored. */
export function createToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashToken(token) }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
