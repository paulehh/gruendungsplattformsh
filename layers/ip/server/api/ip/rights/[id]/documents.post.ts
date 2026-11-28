import { randomUUID } from 'node:crypto'
import { invalid } from '../../../../../../core/shared/errors'
import { cleanFileName, detectDocumentType, DOCUMENT_MAX_BYTES } from '../../../../../shared/rights'
import { addDocument, assertCanAddDocument } from '../../../../services/documents'

/**
 * Document upload (multipart field `file`). The type is decided by the file
 * content (plus the extension for office formats), never by the browser's
 * Content-Type. Rights are checked before the body is read.
 */
export default defineContextHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx }) => {
    const rightId = uuidParam(event, 'id')
    await withTenant(ctx.scope, (db) => assertCanAddDocument(db, ctx, rightId))

    // Refuse oversized uploads before reading the body (multipart overhead included).
    const declaredLength = Number(getRequestHeader(event, 'content-length') ?? 0)
    if (declaredLength > DOCUMENT_MAX_BYTES + 64 * 1024) throw invalid('ip_document_too_large')

    const parts = await readMultipartFormData(event)
    const file = parts?.find((part) => part.name === 'file' && part.data.length > 0)
    if (!file) throw invalid('ip_document_missing')
    if (file.data.length > DOCUMENT_MAX_BYTES) throw invalid('ip_document_too_large')
    const name = cleanFileName(file.filename ?? '')
    const mime = detectDocumentType(file.data, name)
    if (!mime) throw invalid('ip_document_invalid_type')

    const organizationId = ctx.organization.id
    const fileKey = `ip/${rightId}/${randomUUID()}`
    await putFile(organizationId, fileKey, file.data)
    try {
      const document = await withTenant(ctx.scope, (db) =>
        addDocument(db, ctx, rightId, { name, fileKey, mime, sizeBytes: file.data.length }),
      )
      setResponseStatus(event, 201)
      return document
    } catch (error) {
      await deleteFile(organizationId, fileKey).catch(() => {})
      throw error
    }
  },
)
