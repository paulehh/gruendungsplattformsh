import { listSubjects } from '../../../services/subject-access'

/** People of the organization a subject access can be created for. */
export default defineApiHandler(
  { module: 'transfer', access: 'transfer.subject_access.run' },
  ({ db, ctx }) => listSubjects(db, ctx),
)
