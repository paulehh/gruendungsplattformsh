import { previewSubjectAccess } from '../../../../services/subject-access'

/** Areas and number of entries of a subject access, before downloading. */
export default defineApiHandler(
  { module: 'transfer', access: 'transfer.subject_access.run' },
  ({ event, db, ctx }) => previewSubjectAccess(db, ctx, uuidParam(event, 'userId')),
)
