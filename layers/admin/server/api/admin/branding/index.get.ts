import { getBranding } from '../../../services/branding'

export default defineApiHandler(
  { module: 'admin', access: 'admin.branding.manage' },
  ({ ctx, db }) => getBranding(db, ctx),
)
