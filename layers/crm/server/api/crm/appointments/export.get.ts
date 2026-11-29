import { appointmentExportQuerySchema } from '../../../../shared/schemas'
import { exportAppointmentList } from '../../../services/list-export'

/** Appointments of a period as XLSX, CSV or JSON – what the caller may see (J1). */
export default defineApiHandler(
  { module: 'crm', access: 'crm.appointment.read' },
  async ({ event, ctx, db }) =>
    sendDownload(
      event,
      await exportAppointmentList(db, ctx, parseQuery(event, appointmentExportQuerySchema)),
    ),
)
