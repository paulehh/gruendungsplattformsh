import type { Role } from '#layers/core/shared/policy'

/** German display name of a role. */
export function useRoleLabel() {
  const { t } = useI18n()
  return (role: Role | null | undefined) => (role ? t(`core.roles.${role}`) : '')
}
