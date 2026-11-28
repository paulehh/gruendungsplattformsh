import { notFound } from '../../../../../core/shared/errors'
import { getDocumentForDownload } from '../../../services/documents'

/**
 * Download of a document. Always as attachment with the verified content
 * type, never rendered inline by the browser.
 */
export default defineContextHandler(
  { module: 'ip', access: 'ip.right.read' },
  async ({ event, ctx }) => {
    const document = await withTenant(ctx.scope, (db) =>
      getDocumentForDownload(db, ctx, uuidParam(event, 'id')),
    )
    const file = await getFile(ctx.organization.id, document.fileKey)
    if (!file) throw notFound('ip_document_not_found')
    const ascii = document.name.replace(/[^\x20-\x7e]/g, '_').replace(/[\\;]/g, '_')
    setResponseHeaders(event, {
      'Content-Type': document.mime,
      'Content-Length': String(file.length),
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(document.name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    return file
  },
)
