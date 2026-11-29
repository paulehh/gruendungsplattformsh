// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import { platformOperator } from '../../../core/server/db/schema'
import { DEMO_PASSWORD } from '../../../core/shared/demo'
import { createUserWithPassword } from '../../../core/server/services/users'
import { platformAuditLog } from './schema'

/** Demo account of the platform operation (I8) – member of no organization. */
export const DEMO_OPERATOR = { email: 'betrieb@plattform.example', name: 'Robin Engel' }

export async function seed(db: Database): Promise<void> {
  const created = await createUserWithPassword(db, { ...DEMO_OPERATOR, password: DEMO_PASSWORD })
  await db.insert(platformOperator).values({ userId: created.id })
  await db.insert(platformAuditLog).values({
    actorId: null,
    action: 'platform.operator.granted',
    targetOrganizationId: null,
    meta: { userId: created.id },
  })
}
