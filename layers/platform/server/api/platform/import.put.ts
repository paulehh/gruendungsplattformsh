import { createHash, timingSafeEqual } from 'node:crypto'
import { useEnv } from '../../../../core/server/env'
import { DomainError } from '../../../../core/shared/errors'
import { isPlatformEmpty, restorePlatformArchive } from '../../services/migration'

function sameToken(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

/**
 * Restores a complete backup into this new, empty installation (M14). No
 * session exists yet: the one-time code from MIGRATION_IMPORT_TOKEN
 * authorizes it. Without that code, or once there are accounts, the endpoint
 * does not exist (404). The file streams in as the raw request body.
 */
export default definePublicHandler({ rateKey: 'platform-import', limit: 5 }, async (event) => {
  const env = useEnv()
  const token = getRequestHeader(event, 'x-migration-token') ?? ''
  if (!env.MIGRATION_IMPORT_TOKEN || !sameToken(token, env.MIGRATION_IMPORT_TOKEN)) {
    throw new DomainError('not_found', 404)
  }
  if (!(await isPlatformEmpty(useOwnerUrl()))) throw new DomainError('not_found', 404)
  let passphrase: string
  try {
    passphrase = decodeURIComponent(getRequestHeader(event, 'x-migration-passphrase') ?? '')
  } catch {
    throw new DomainError('migration_passphrase_wrong', 400)
  }
  await pauseJobs()
  try {
    const result = await restorePlatformArchive({
      adminUrl: useOwnerUrl(),
      appUrl: env.DATABASE_URL,
      files: useMigrationFiles(),
      passphrase,
      input: event.node.req,
    })
    logger.info('platform.imported', { files: result.files })
    return result
  } finally {
    await resumeJobs()
  }
})
