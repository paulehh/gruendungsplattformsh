import type { AppAction } from '#gp/modules'
import { modules } from '#gp/modules'
import { collectPermissions } from '#layers/core/shared/modules'
import type { Actor, ResourceRef } from '#layers/core/shared/policy'
import { createPolicy } from '#layers/core/shared/policy'

// Same policy code as on the server – the UI never invents its own rules.
const policy = createPolicy(collectPermissions(modules))

export function usePermissions() {
  const { session } = useSession()

  const actor = computed<Actor | null>(() =>
    session.value
      ? {
          userId: session.value.user.id,
          organizationId: session.value.organization.id,
          role: session.value.role,
          teamIds: session.value.teams.map((team) => team.id),
        }
      : null,
  )
  const role = computed(() => session.value?.role ?? null)
  /** Advisory team = advisors and admins (they see everything in the org). */
  const isAdvisoryTeam = computed(() => role.value === 'advisor' || role.value === 'admin')

  function canAccess(action: AppAction): boolean {
    return actor.value ? policy.canAccess(actor.value, action) : false
  }
  function can(action: AppAction, resource?: ResourceRef): boolean {
    return actor.value ? policy.can(actor.value, action, resource) : false
  }
  function isModuleEnabled(moduleId: string): boolean {
    return session.value?.enabledModules.includes(moduleId) ?? false
  }

  return { actor, role, isAdvisoryTeam, can, canAccess, isModuleEnabled }
}
