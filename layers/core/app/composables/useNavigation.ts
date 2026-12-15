import type { AppAction } from '#gp/modules'
import { modules } from '#gp/modules'
import type {
  DashboardWidget,
  ModuleDefinition,
  NavItem,
  NavSection,
  TeamTab,
} from '#layers/core/shared/modules'
import { NAV_SECTIONS } from '#layers/core/shared/modules'

export interface NavGroup {
  section: NavSection
  items: NavItem[]
}

/** Sidebar entries for the current user: enabled modules ∩ permissions. */
export function useNavigation() {
  const { canAccess, isModuleEnabled, isAdvisoryTeam } = usePermissions()

  const enabledModules = computed<ModuleDefinition[]>(() =>
    (modules as readonly ModuleDefinition[]).filter((mod) => isModuleEnabled(mod.id)),
  )

  const groups = computed<NavGroup[]>(() => {
    const items = enabledModules.value
      .flatMap((mod) => mod.nav ?? [])
      .filter((item) => !item.permission || canAccess(item.permission as AppAction))
    return NAV_SECTIONS.map((section) => ({
      section,
      items: items.filter((item) => item.section === section).sort((a, b) => a.order - b.order),
    })).filter((group) => group.items.length > 0)
  })

  const teamTabs = computed<Array<TeamTab & { moduleId: string }>>(() =>
    enabledModules.value
      .flatMap((mod) => (mod.teamTabs ?? []).map((tab) => ({ ...tab, moduleId: mod.id })))
      .filter((tab) => canAccess(tab.permission as AppAction))
      .sort((a, b) => a.order - b.order),
  )

  const dashboardWidgets = computed<DashboardWidget[]>(() =>
    enabledModules.value
      .flatMap((mod) => mod.dashboard ?? [])
      .filter(
        (widget) =>
          widget.audience === 'all' || (widget.audience === 'advisory') === isAdvisoryTeam.value,
      )
      .filter((widget) => !widget.permission || canAccess(widget.permission as AppAction))
      .sort((a, b) => a.order - b.order),
  )

  return { groups, teamTabs, dashboardWidgets, enabledModules }
}
