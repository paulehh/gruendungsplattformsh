import { DEFAULT_DIMENSION_KEYS } from '#layers/knowledge/shared/dimensions'

export interface DimensionOption {
  key: string
  name: string
}

/**
 * Readiness dimensions for labels and the link editor. Asks the readiness
 * module for the organization's own model when that module is active and
 * falls back to the six default dimensions otherwise – the knowledge base
 * works without the readiness module.
 */
export function useKnowledgeDimensions() {
  const { t, te } = useI18n()
  const { isModuleEnabled } = usePermissions()
  const requestFetch = useRequestFetch()

  const { data: remote } = useAsyncData<DimensionOption[] | null>(
    'knowledge:dimensions',
    async () => {
      if (!isModuleEnabled('readiness')) return null
      try {
        const list = await requestFetch<DimensionOption[]>('/api/readiness/model/dimensions')
        return Array.isArray(list) && list.length > 0 ? list : null
      } catch {
        return null
      }
    },
    { default: () => null },
  )

  const dimensions = computed<DimensionOption[]>(
    () =>
      remote.value ??
      DEFAULT_DIMENSION_KEYS.map((key) => ({ key, name: t(`knowledge.dimensions.${key}`) })),
  )

  /** Display name of a dimension key; unknown keys are shown as they are. */
  function dimensionName(key: string): string {
    const known = dimensions.value.find((dimension) => dimension.key === key)
    if (known) return known.name
    return te(`knowledge.dimensions.${key}`) ? t(`knowledge.dimensions.${key}`) : key
  }

  return { dimensions, dimensionName }
}
