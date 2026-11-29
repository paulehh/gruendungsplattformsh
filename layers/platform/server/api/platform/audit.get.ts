import { withUser } from '../../../../core/server/db/client'
import type { PlatformAuditEntryDto } from '../../../shared/schemas'
import { listPlatformAudit } from '../../services/audit'

/** The latest 50 entries of the platform protocol. */
export default definePlatformHandler({}, ({ actor }): Promise<PlatformAuditEntryDto[]> =>
  withUser(useDb(), actor.id, (tx) => listPlatformAudit(tx)),
)
