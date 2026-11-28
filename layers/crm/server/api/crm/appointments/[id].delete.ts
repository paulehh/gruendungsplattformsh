import { deleteAppointment } from '../../../services/appointments'

export default defineApiHandler(
  { module: 'crm', access: 'crm.appointment.manage' },
  async ({ event, ctx, db }) => {
    await deleteAppointment(db, ctx, uuidParam(event, 'id'))
    return { ok: true }
  },
)
