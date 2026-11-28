import { useEnv } from '#layers/core/server/env'
import type { Fetcher } from '../services/fetcher'
import { createFetcher } from '../services/fetcher'

let fetcher: Fetcher | undefined

/** The guarded fetcher with the operator's settings (ADR 0019). */
export function createNewsFetcher(): Fetcher {
  if (!fetcher) {
    const env = useEnv()
    fetcher = createFetcher({
      enabled: env.NEWS_FETCH_ENABLED,
      privateHosts: env.NEWS_FETCH_PRIVATE_HOSTS,
    })
  }
  return fetcher
}
