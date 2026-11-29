import { eq } from 'drizzle-orm'
import type { Queryable } from '../db/client'
import { platformOperator } from '../db/schema'

/**
 * Whether the person operates the platform (I8, ADR 0024). Row level security
 * shows the row only to the person themself: call it inside `withUser` or
 * `withTenant` for exactly this person – for anybody else it answers `false`
 * (fail closed).
 */
export async function isPlatformOperator(db: Queryable, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: platformOperator.userId })
    .from(platformOperator)
    .where(eq(platformOperator.userId, userId))
  return Boolean(row)
}
