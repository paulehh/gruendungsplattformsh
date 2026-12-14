import { PassThrough } from 'node:stream'
import { recordPlatformAudit } from '../../services/audit'
import { assertPassphrase, writePlatformArchive } from '../../services/migration'

/**
 * Complete backup for a move (M14): the browser posts the passphrase as a
 * plain form, so the file streams straight to disk as a download.
 */
export default definePlatformHandler({}, async ({ event, actor }) => {
  const body = (await readBody<{ passphrase?: unknown }>(event)) ?? {}
  assertPassphrase(body.passphrase)
  const passphrase = body.passphrase
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')
  setResponseHeaders(event, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="gruendungsplattform-${stamp}.gpmig"`,
    'Cache-Control': 'no-store',
  })
  const output = new PassThrough()
  writePlatformArchive({
    adminUrl: useOwnerUrl(),
    files: useMigrationFiles(),
    passphrase,
    output,
  })
    .then(({ files }) =>
      recordPlatformAudit(useDb(), {
        actorId: actor.id,
        action: 'platform.exported',
        targetOrganizationId: null,
        meta: { files },
      }),
    )
    .catch((error: unknown) => {
      logger.error('platform.export_failed', {
        error: error instanceof Error ? error.message : 'unknown',
      })
      output.destroy(error instanceof Error ? error : new Error('export failed'))
    })
  return sendStream(event, output)
})
