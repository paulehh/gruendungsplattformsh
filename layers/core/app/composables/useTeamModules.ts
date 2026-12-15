import type { TeamModuleDto } from '#layers/core/shared/schemas'

/**
 * Modules that can be switched for a team, with their state (M15). One key
 * per team: the team page (notes on tabs the team does not see) and the
 * switches in the overview share the data, so a switch updates both.
 */
export function useTeamModules(teamId: MaybeRefOrGetter<string>) {
  return useFetch<TeamModuleDto[]>(() => `/api/teams/${toValue(teamId)}/modules`, {
    key: () => `team-modules:${toValue(teamId)}`,
    default: () => [],
  })
}
