import { and, eq, inArray } from 'drizzle-orm'
import type { Database } from '../../../core/server/db/client'
import type { DataClass } from '../../shared/data-policy'
import { aiDataPolicy } from '../../server/db/schema'

/**
 * Releases data classes to a provider for one test and returns the function
 * that restores the previous rows. Other test files change the same matrix
 * (shared seed database), so the test must leave it as it found it.
 */
export async function releaseClasses(
  owner: Database,
  organizationId: string,
  providerId: string,
  classes: DataClass[],
): Promise<() => Promise<void>> {
  const where = and(
    eq(aiDataPolicy.organizationId, organizationId),
    eq(aiDataPolicy.providerId, providerId),
    inArray(aiDataPolicy.dataClass, classes),
  )
  const before = await owner
    .select({ dataClass: aiDataPolicy.dataClass, allowed: aiDataPolicy.allowed })
    .from(aiDataPolicy)
    .where(where)
  await owner
    .insert(aiDataPolicy)
    .values(classes.map((dataClass) => ({ organizationId, providerId, dataClass, allowed: true })))
    .onConflictDoUpdate({
      target: [aiDataPolicy.organizationId, aiDataPolicy.providerId, aiDataPolicy.dataClass],
      set: { allowed: true },
    })
  return async () => {
    await owner.delete(aiDataPolicy).where(where)
    if (before.length) {
      await owner
        .insert(aiDataPolicy)
        .values(before.map((row) => ({ organizationId, providerId, ...row })))
    }
  }
}
