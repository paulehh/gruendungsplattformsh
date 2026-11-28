import { invalid } from '../../../../../core/shared/errors'
import { detectImageType, LOGO_MAX_BYTES } from '../../../../shared/images'
import { setLogo } from '../../../services/branding'

/**
 * Logo upload (multipart field `logo`). PNG, JPEG or WebP, verified by the
 * file content – never by file name or the browser's Content-Type. SVG is
 * deliberately not accepted (it can carry scripts).
 */
export default defineContextHandler(
  { module: 'admin', access: 'admin.branding.manage' },
  async ({ event, ctx }) => {
    // Refuse oversized uploads before reading the body (multipart overhead included).
    const declaredLength = Number(getRequestHeader(event, 'content-length') ?? 0)
    if (declaredLength > LOGO_MAX_BYTES + 64 * 1024) throw invalid('logo_too_large')

    const parts = await readMultipartFormData(event)
    const file = parts?.find((part) => part.name === 'logo' && part.data.length > 0)
    if (!file) throw invalid('logo_missing')
    if (file.data.length > LOGO_MAX_BYTES) throw invalid('logo_too_large')
    const mime = detectImageType(file.data)
    if (!mime) throw invalid('logo_invalid_type')

    const organizationId = ctx.organization.id
    const key = `branding/logo-${Date.now()}`
    await putFile(organizationId, key, file.data)
    try {
      const result = await withTenant(ctx.scope, (db) => setLogo(db, ctx, { key, mime }))
      if (result.previousKey && result.previousKey !== key) {
        await deleteFile(organizationId, result.previousKey).catch(() =>
          logger.warn('admin.branding.old_logo_not_deleted', { organizationId }),
        )
      }
      return result.branding
    } catch (error) {
      await deleteFile(organizationId, key).catch(() => {})
      throw error
    }
  },
)
