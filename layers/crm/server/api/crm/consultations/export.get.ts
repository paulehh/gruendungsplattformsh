import { consultationExportQuerySchema } from '../../../../shared/schemas'
import { exportConsultationList } from '../../../services/list-export'

/** Consultation requests with the filter of the page as XLSX, CSV or JSON (J1). */
export default defineApiHandler(
  { module: 'crm', access: 'crm.consultation.read' },
  async ({ event, ctx, db }) =>
    sendDownload(
      event,
      await exportConsultationList(db, ctx, parseQuery(event, consultationExportQuerySchema)),
    ),
)
