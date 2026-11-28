import { consultationCreateSchema } from '../../../../shared/schemas'
import { createConsultationRequest } from '../../../services/consultations'

/** Manual consultation request by a team member or the advisory team. */
export default defineApiHandler(
  { module: 'crm', access: 'crm.consultation.create' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, consultationCreateSchema)
    setResponseStatus(event, 201)
    return createConsultationRequest(db, ctx, { ...input, source: 'manual' })
  },
)
