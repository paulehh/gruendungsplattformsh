import { buildDigest } from '../../../services/digest'

/** The weekly digest as the caller sees it (H8). */
export default defineApiHandler({ module: 'crm', access: 'crm.digest.read' }, ({ ctx, db }) =>
  buildDigest(db, ctx),
)
