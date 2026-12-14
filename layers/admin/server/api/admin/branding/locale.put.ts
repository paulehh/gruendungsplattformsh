import { accountLocaleSchema } from '../../../../../core/shared/schemas'
import { updateDefaultLocale } from '../../../services/branding'

/** Default language of the organization (M7). */
export default defineApiHandler(
  { module: 'admin', access: 'admin.branding.manage' },
  async ({ event, ctx, db }) => {
    const { locale } = await parseBody(event, accountLocaleSchema)
    return updateDefaultLocale(db, ctx, locale)
  },
)
