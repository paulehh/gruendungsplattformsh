import { appointmentListQuerySchema } from '../../../../shared/schemas'
import { listAppointments } from '../../../services/appointments'

export default defineApiHandler(
  { module: 'crm', access: 'crm.appointment.read' },
  ({ event, ctx, db }) => listAppointments(db, ctx, parseQuery(event, appointmentListQuerySchema)),
)
