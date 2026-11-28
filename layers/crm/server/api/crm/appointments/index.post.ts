import { appointmentCreateSchema } from '../../../../shared/schemas'
import { createAppointment } from '../../../services/appointments'

export default defineApiHandler(
  { module: 'crm', access: 'crm.appointment.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, appointmentCreateSchema)
    setResponseStatus(event, 201)
    return createAppointment(db, ctx, input)
  },
)
