import { createSubjectAccess } from '../../../../services/subject-access'

/** The subject access as ZIP (Art. 15 GDPR); logged in the audit trail. */
export default defineApiHandler(
  { module: 'transfer', access: 'transfer.subject_access.run' },
  async ({ event, db, ctx }) =>
    sendDownload(event, await createSubjectAccess(db, ctx, uuidParam(event, 'userId'))),
)
