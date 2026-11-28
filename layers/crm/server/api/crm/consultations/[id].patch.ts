import { consultationUpdateSchema } from '../../../../shared/schemas'
import { updateConsultationStatus } from '../../../services/consultations'

export default defineApiHandler(
  { module: 'crm', access: 'crm.consultation.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, consultationUpdateSchema)
    return updateConsultationStatus(db, ctx, uuidParam(event, 'id'), input.status)
  },
)
