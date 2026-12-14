import { useEnv } from '../../../../core/server/env'
import type { PlatformStateDto } from '../../../shared/schemas'
import { isMaintenance, isPlatformEmpty } from '../../services/migration'

/**
 * Public state of the platform (M14): maintenance mode, and whether this
 * installation accepts a complete backup (one-time code set, still empty).
 */
export default definePublicHandler(
  { rateKey: 'platform-state', limit: 60 },
  async (): Promise<PlatformStateDto> => {
    const env = useEnv()
    const importAvailable =
      Boolean(env.MIGRATION_IMPORT_TOKEN && env.DATABASE_ADMIN_URL) &&
      (await isPlatformEmpty(env.DATABASE_ADMIN_URL!))
    return { maintenance: await isMaintenance(useDb()), importAvailable }
  },
)
