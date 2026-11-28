import { brandingUpdateSchema } from '../../../../shared/schemas'
import { updateBranding } from '../../../services/branding'

export default defineApiHandler(
  { module: 'admin', access: 'admin.branding.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, brandingUpdateSchema)
    return updateBranding(db, ctx, input)
  },
)
