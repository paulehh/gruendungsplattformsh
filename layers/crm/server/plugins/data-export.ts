import { registerExportSource } from '#layers/transfer/server/services/sources'
import { crmExportSource } from '../services/data-export'

/** CRM data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(crmExportSource))
