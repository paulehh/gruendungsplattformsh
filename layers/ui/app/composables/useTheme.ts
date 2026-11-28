/**
 * Links the organization theme (design tokens derived from the primary
 * color). The version in the URL changes when branding is saved, so the new
 * colors apply immediately without a reload.
 */
export function useTheme() {
  const { session } = useSession()
  const href = computed(() => {
    const org = session.value?.organization.id ?? 'default'
    const version = session.value?.branding.version ?? '0'
    return `/api/branding/theme.css?o=${org}&v=${version}`
  })
  useHead({ link: [{ key: 'gp-theme', rel: 'stylesheet', href }] })
}
