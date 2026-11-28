import type { Database } from '../../../core/server/db/client'
import type { SeedRefs } from '../../../core/server/db/seed'
import { aiTeamConsent } from './schema'

/**
 * SolarSense has opted in, so the demo shows team context in the assistant and
 * in the briefing of the advisory team. MediTrack has not.
 */
export async function seed(db: Database, refs: SeedRefs): Promise<void> {
  const nord = refs.nordstadt
  await db.insert(aiTeamConsent).values(
    (['readiness', 'tasks', 'advisory'] as const).map((area) => ({
      organizationId: nord.id,
      teamId: nord.teams.solarsense!,
      area,
      allowed: true,
      updatedBy: nord.users.team,
    })),
  )
}
