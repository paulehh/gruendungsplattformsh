import type { PermissionDef, PermissionMap } from './policy'
import type { RetentionMap } from './retention'

/** Sidebar groups, rendered in this order. */
export const NAV_SECTIONS = ['work', 'knowledge', 'admin', 'planned'] as const
export type NavSection = (typeof NAV_SECTIONS)[number]

export interface NavItem {
  /** Route path. */
  to: string
  /** i18n key of the label. */
  labelKey: string
  /** Icon name from layers/ui/app/utils/icons.ts. */
  icon: string
  section: NavSection
  /** Sort order inside the section (lower first). */
  order: number
  /** Action the actor must be able to access to see this entry (omit: every member). */
  permission?: string
}

/** A tab that a module contributes to the team detail page. */
export interface TeamTab {
  id: string
  labelKey: string
  /** Globally registered component name (file must end in `.global.vue`). */
  component: string
  order: number
  permission: string
}

/** A card that a module contributes to the start page. */
export interface DashboardWidget {
  id: string
  /** Globally registered component name (file must end in `.global.vue`). */
  component: string
  order: number
  /** Who the widget is for: founders, the advisory team (advisors + admins) or everyone. */
  audience: 'founder' | 'advisory' | 'all'
  permission?: string
}

export interface ModuleDefinition<P extends PermissionMap = PermissionMap> {
  /** Stable identifier, equals the layer directory name. */
  id: string
  nameKey: string
  descriptionKey: string
  /** `planned` modules only ship a data model draft and an empty state. */
  status: 'active' | 'planned'
  /** Session in which a planned module is scheduled (see BACKLOG.md). */
  plannedSession?: number
  /** Whether an organization admin may switch the module off. */
  toggleable: boolean
  /**
   * Switched on per founding team (M15, ADR 0029): founders see the module
   * only for teams it is switched on for; new teams start without it. The
   * advisory team always sees it. Founder rights on team data must be
   * team-scoped: only those follow the switch of the individual team. Other
   * founder rights (e.g. the assistant's chat) apply as soon as one of their
   * teams has the module.
   */
  teamToggleable?: boolean
  /**
   * Serves the platform operation, not the organizations (I8): no entry in
   * the module list of an organization, no rights in the role matrix.
   */
  platform?: boolean
  defaultEnabled: boolean
  /** Ids of modules this one needs (documentation + sanity check). */
  dependsOn?: readonly string[]
  /** Action name → definition. Action names are `<module>.<entity>.<verb>`. */
  permissions: P
  nav?: readonly NavItem[]
  teamTabs?: readonly TeamTab[]
  dashboard?: readonly DashboardWidget[]
  /** Retention and deletion of every table of the module (M3, `docs/retention.md`). */
  retention?: RetentionMap
}

/**
 * Declares a module. Each layer exports one definition as the default export
 * of `layers/<id>/module.ts`; the registry (layers/core/modules/registry.ts)
 * picks it up automatically.
 *
 * `module.ts` is imported by client AND server – keep it free of side effects
 * and of server-only imports.
 */
export function defineModule<const P extends Record<string, PermissionDef>>(
  definition: ModuleDefinition<P>,
): ModuleDefinition<P> {
  for (const action of Object.keys(definition.permissions)) {
    if (!action.startsWith(`${definition.id}.`)) {
      throw new Error(`Permission "${action}" must be prefixed with module id "${definition.id}."`)
    }
  }
  return definition
}

/** Merges the permissions of all modules into one map for `createPolicy`. */
export function collectPermissions(modules: readonly ModuleDefinition[]): PermissionMap {
  const all: PermissionMap = {}
  for (const mod of modules) {
    for (const [action, def] of Object.entries(mod.permissions)) {
      if (all[action]) throw new Error(`Duplicate permission "${action}"`)
      all[action] = def
    }
  }
  return all
}

/** Modules enabled for an organization: defaults overridden by stored flags. */
export function resolveEnabledModules(
  modules: readonly ModuleDefinition[],
  flags: ReadonlyArray<{ moduleId: string; enabled: boolean }>,
): string[] {
  const stored = new Map(flags.map((f) => [f.moduleId, f.enabled]))
  return modules
    .filter((mod) => (mod.toggleable ? (stored.get(mod.id) ?? mod.defaultEnabled) : true))
    .map((mod) => mod.id)
}

/** Ids of the modules that are switched on per founding team (M15). */
export function teamToggleableModuleIds(modules: readonly ModuleDefinition[]): string[] {
  return modules.filter((mod) => mod.teamToggleable).map((mod) => mod.id)
}

export interface FounderModules {
  /** Modules the founder sees: a team module only if one of their teams has it. */
  enabledModules: string[]
  /** Per team module (enabled in the organization): own teams that have it. */
  moduleTeamIds: Record<string, string[]>
}

/**
 * What a founder sees (M15): the organization's modules, narrowed per team.
 * `switchedOn` lists the (team, module) pairs switched on for the founder's
 * teams; pairs of other teams are ignored.
 */
export function resolveFounderModules(
  modules: readonly ModuleDefinition[],
  enabledModules: readonly string[],
  teamIds: readonly string[],
  switchedOn: ReadonlyArray<{ teamId: string; moduleId: string }>,
): FounderModules {
  const moduleTeamIds: Record<string, string[]> = {}
  for (const moduleId of teamToggleableModuleIds(modules)) {
    if (!enabledModules.includes(moduleId)) continue
    moduleTeamIds[moduleId] = teamIds.filter((teamId) =>
      switchedOn.some((entry) => entry.teamId === teamId && entry.moduleId === moduleId),
    )
  }
  return {
    enabledModules: enabledModules.filter((id) => {
      const teams = moduleTeamIds[id]
      return teams === undefined || teams.length > 0
    }),
    moduleTeamIds,
  }
}
