import { eq } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { organizationModule } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, notFound } from '../../../core/shared/errors'
import type { ModuleDefinition } from '../../../core/shared/modules'
import { resolveEnabledModules } from '../../../core/shared/modules'
import type { ModuleStateDto } from '../../shared/schemas'
import { recordAudit } from '../../../core/server/services/audit'

/**
 * Feature flags per organization. The list of modules comes from the module
 * registry (`#gp/modules`) and is passed in, so the service stays testable.
 */
export async function listModuleStates(
  db: Tx,
  ctx: RequestContext,
  modules: readonly ModuleDefinition[],
): Promise<ModuleStateDto[]> {
  ctx.authorize('admin.module.manage')
  const flags = await db
    .select({ moduleId: organizationModule.moduleId, enabled: organizationModule.enabled })
    .from(organizationModule)
    .where(eq(organizationModule.organizationId, ctx.organization.id))
  const enabled = new Set(resolveEnabledModules(modules, flags))

  // Platform operation (I8) is no module of an organization.
  return modules
    .filter((mod) => !mod.platform)
    .map((mod) => ({
      id: mod.id,
      nameKey: mod.nameKey,
      descriptionKey: mod.descriptionKey,
      status: mod.status,
      plannedSession: mod.plannedSession ?? null,
      toggleable: mod.toggleable,
      enabled: enabled.has(mod.id),
    }))
}

export async function setModuleEnabled(
  db: Tx,
  ctx: RequestContext,
  modules: readonly ModuleDefinition[],
  moduleId: string,
  enabled: boolean,
): Promise<ModuleStateDto> {
  ctx.authorize('admin.module.manage')
  const mod = modules.find((candidate) => candidate.id === moduleId)
  if (!mod) throw notFound('module_not_found')
  if (!mod.toggleable) throw conflict('module_not_toggleable')

  const organizationId = ctx.organization.id
  await db
    .insert(organizationModule)
    .values({ organizationId, moduleId, enabled })
    .onConflictDoUpdate({
      target: [organizationModule.organizationId, organizationModule.moduleId],
      set: { enabled, updatedAt: new Date() },
    })
  await recordAudit(db, {
    organizationId,
    actorId: ctx.user.id,
    action: enabled ? 'admin.module.enabled' : 'admin.module.disabled',
    entityType: 'module',
    entityId: moduleId,
  })

  return {
    id: mod.id,
    nameKey: mod.nameKey,
    descriptionKey: mod.descriptionKey,
    status: mod.status,
    plannedSession: mod.plannedSession ?? null,
    toggleable: mod.toggleable,
    enabled,
  }
}
