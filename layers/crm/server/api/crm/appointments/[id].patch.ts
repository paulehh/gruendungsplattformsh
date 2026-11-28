import { appointmentUpdateSchema } from '../../../../shared/schemas'
import { updateAppointment } from '../../../services/appointments'

export default defineApiHandler(
  { module: 'crm', access: 'crm.appointment.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, appointmentUpdateSchema)
    return updateAppointment(db, ctx, uuidParam(event, 'id'), input)
  },
)
