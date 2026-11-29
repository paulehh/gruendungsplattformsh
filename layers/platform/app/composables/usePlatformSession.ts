import type { PlatformSessionDto } from '#layers/platform/shared/schemas'

/** The signed-in platform operator (I8); shared by layout and pages. */
export function usePlatformSession() {
  return useFetch<PlatformSessionDto>('/api/platform/session', { key: 'platform:session' })
}
