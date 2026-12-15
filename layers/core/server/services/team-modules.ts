import { and, asc, eq, inArray, ne } from 'drizzle-orm'
import { conflict, notFound } from '../../shared/errors'
import type { ModuleDefinition } from '../../shared/modules'
import type { TeamModuleDto } from '../../shared/schemas'
import type { Tx } from '../db/client'
import { team, teamModule } from '../db/schema'
import { recordAudit } from './audit'
import type { RequestContext } from './context'
import { requireTeamAccess } from './teams'

/**
 * Modules per founding team (M15, ADR 0029). A module marked
 * `teamToggleable` reaches a team's founders only when it is switched on for
 * that team; the advisory team always sees it. Admins and advisors switch.
 */
const MANAGE = 'core.teamModule.manage'

/**
 * Which of the given teams have the module switched on. For checks that do
 * not run with the founder's own context: jobs that write to team members,
 * the assistant's consent for the advisory team.
 */
export async function teamIdsWithModule(
  db: Tx,
  moduleId: string,
  teamIds: readonly string[],
): Promise<Set<string>> {
  if (teamIds.length === 0) return new Set()
  const rows = await db
    .select({ teamId: teamModule.teamId })
    .from(teamModule)
    .where(and(eq(teamModule.moduleId, moduleId), inArray(teamModule.teamId, [...teamIds])))
  return new Set(rows.map((row) => row.teamId))
}

/** Every switched-on (team, module) pair of the organization, for the overview. */
export async function listSwitchedOn(
  db: Tx,
  ctx: RequestContext,
): Promise<Array<{ teamId: string; moduleId: string }>> {
  ctx.authorize(MANAGE)
  return db
    .select({ teamId: teamModule.teamId, moduleId: teamModule.moduleId })
    .from(teamModule)
    .where(eq(teamModule.organizationId, ctx.organization.id))
    .orderBy(asc(teamModule.moduleId), asc(teamModule.teamId))
}

/** Modules that can be switched for teams: per team and enabled for the organization. */
function switchable(ctx: RequestContext, modules: readonly ModuleDefinition[]) {
  return modules.filter((mod) => mod.teamToggleable && ctx.isModuleEnabled(mod.id))
}

function findSwitchable(
  ctx: RequestContext,
  modules: readonly ModuleDefinition[],
  moduleId: string,
): ModuleDefinition {
  const mod = modules.find((candidate) => candidate.id === moduleId)
  if (!mod) throw notFound('module_not_found')
  if (!mod.teamToggleable) throw conflict('module_not_per_team')
  if (!ctx.isModuleEnabled(mod.id)) throw conflict('module_off_in_organization')
  return mod
}

const toDto = (mod: ModuleDefinition, enabled: boolean): TeamModuleDto => ({
  id: mod.id,
  nameKey: mod.nameKey,
  descriptionKey: mod.descriptionKey,
  enabled,
})

/** The modules of one team that can be switched, with their state (team page). */
export async function listTeamModules(
  db: Tx,
  ctx: RequestContext,
  modules: readonly ModuleDefinition[],
  teamId: string,
): Promise<TeamModuleDto[]> {
  await requireTeamAccess(db, ctx, teamId, MANAGE)
  const rows = await db
    .select({ moduleId: teamModule.moduleId })
    .from(teamModule)
    .where(eq(teamModule.teamId, teamId))
  const on = new Set(rows.map((row) => row.moduleId))
  return switchable(ctx, modules).map((mod) => toDto(mod, on.has(mod.id)))
}

/** Switches a module on or off for one team; a real change is recorded. */
export async function setTeamModule(
  db: Tx,
  ctx: RequestContext,
  modules: readonly ModuleDefinition[],
  teamId: string,
  moduleId: string,
  enabled: boolean,
): Promise<TeamModuleDto> {
  // Load the team under row level security first (ids from user input).
  await requireTeamAccess(db, ctx, teamId, MANAGE)
  const mod = findSwitchable(ctx, modules, moduleId)
  const organizationId = ctx.organization.id

  const changed = enabled
    ? await db
        .insert(teamModule)
        .values({ organizationId, teamId, moduleId })
        .onConflictDoNothing()
        .returning({ id: teamModule.id })
    : await db
        .delete(teamModule)
        .where(and(eq(teamModule.teamId, teamId), eq(teamModule.moduleId, moduleId)))
        .returning({ id: teamModule.id })
  if (changed.length > 0) {
    await recordAudit(db, {
      organizationId,
      actorId: ctx.user.id,
      action: enabled ? 'core.team.module_enabled' : 'core.team.module_disabled',
      entityType: 'team',
      entityId: teamId,
      meta: { module: moduleId },
    })
  }
  return toDto(mod, enabled)
}

/**
 * Switches a module on or off for every team that is not archived
 * (Admin › Module). One audit entry with the number of changed teams.
 */
export async function setModuleForAllTeams(
  db: Tx,
  ctx: RequestContext,
  modules: readonly ModuleDefinition[],
  moduleId: string,
  enabled: boolean,
): Promise<{ changed: number }> {
  ctx.authorize(MANAGE)
  findSwitchable(ctx, modules, moduleId)
  const organizationId = ctx.organization.id
  const teams = await db
    .select({ id: team.id })
    .from(team)
    .where(and(eq(team.organizationId, organizationId), ne(team.status, 'archived')))
  const teamIds = teams.map((row) => row.id)
  if (teamIds.length === 0) return { changed: 0 }

  const changed = enabled
    ? await db
        .insert(teamModule)
        .values(teamIds.map((teamId) => ({ organizationId, teamId, moduleId })))
        .onConflictDoNothing()
        .returning({ id: teamModule.id })
    : await db
        .delete(teamModule)
        .where(and(eq(teamModule.moduleId, moduleId), inArray(teamModule.teamId, teamIds)))
        .returning({ id: teamModule.id })
  if (changed.length > 0) {
    await recordAudit(db, {
      organizationId,
      actorId: ctx.user.id,
      action: enabled ? 'core.team.module_enabled_all' : 'core.team.module_disabled_all',
      entityType: 'module',
      entityId: moduleId,
      meta: { teams: changed.length },
    })
  }
  return { changed: changed.length }
}
