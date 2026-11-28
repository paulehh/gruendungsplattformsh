import { consultationListQuerySchema } from '../../../../shared/schemas'
import { listConsultations } from '../../../services/consultations'

export default defineApiHandler(
  { module: 'crm', access: 'crm.consultation.read' },
  ({ event, ctx, db }) => {
    const query = parseQuery(event, consultationListQuerySchema)
    return listConsultations(db, ctx, {
      status: query.status,
      pending: query.pending === 'true',
      teamId: query.teamId,
    })
  },
)
