import { eq } from 'drizzle-orm'
import type { Tx } from '#layers/core/server/db/client'
import { membership, user } from '#layers/core/server/db/schema'
import type { KnownPerson } from '../../shared/pseudonym'

/**
 * People whose names are replaced before external calls (H10): everyone with
 * a membership in the organization, active or not. The membership filter is
 * explicit – RLS lets a person see their own memberships everywhere.
 */
export function loadKnownPeople(tx: Tx, organizationId: string): Promise<KnownPerson[]> {
  return tx
    .select({ name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, organizationId))
}
