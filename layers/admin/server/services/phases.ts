import { asc, count, eq, inArray } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team, teamPhase } from '../../../core/server/db/schema'
import { recordAudit } from '../../../core/server/services/audit'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, invalid } from '../../../core/shared/errors'
import { planColumns } from '../../../ui/shared/kanban'
import type { AdminPhaseDto, phasesUpdateSchema } from '../../shared/schemas'

/** Support phases of the organization in order, with the number of teams in each. */
export async function listPhases(db: Tx, ctx: RequestContext): Promise<AdminPhaseDto[]> {
  ctx.authorize('admin.phase.manage')
  return db
    .select({
      id: teamPhase.id,
      name: teamPhase.name,
      position: teamPhase.position,
      teamCount: count(team.id),
    })
    .from(teamPhase)
    .leftJoin(team, eq(team.phaseId, teamPhase.id))
    .groupBy(teamPhase.id)
    .orderBy(asc(teamPhase.position), asc(teamPhase.name), asc(teamPhase.id))
}

/**
 * Replaces the support phases (see `phasesUpdateSchema`). Teams keep their
 * phase when it is renamed or moved; a phase that still has teams cannot be
 * removed (`team_phase_in_use`).
 */
export async function replacePhases(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof phasesUpdateSchema>,
): Promise<AdminPhaseDto[]> {
  ctx.authorize('admin.phase.manage')
  const existing = await listPhases(db, ctx)
  const plan = planColumns(existing, input.phases)
  if (plan.unknown.length) throw invalid('team_phase_invalid')
  const inUse = existing.filter((phase) => plan.remove.includes(phase.id) && phase.teamCount > 0)
  if (inUse.length)
    throw conflict('team_phase_in_use', { phaseIds: inUse.map((phase) => phase.id) })

  if (plan.remove.length) await db.delete(teamPhase).where(inArray(teamPhase.id, plan.remove))
  const renamed = plan.update.filter(
    (phase) => existing.find((stored) => stored.id === phase.id)?.name !== phase.name,
  ).length
  for (const phase of plan.update) {
    await db
      .update(teamPhase)
      .set({ name: phase.name, position: phase.position })
      .where(eq(teamPhase.id, phase.id))
  }
  if (plan.create.length) {
    await db
      .insert(teamPhase)
      .values(plan.create.map((phase) => ({ ...phase, organizationId: ctx.organization.id })))
  }
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'admin.phase.updated',
    entityType: 'organization',
    entityId: ctx.organization.id,
    meta: { created: plan.create.length, renamed, removed: plan.remove.length },
  })
  return listPhases(db, ctx)
}
