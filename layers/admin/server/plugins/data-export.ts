import { registerExportSource } from '#layers/transfer/server/services/sources'
import { adminExportSource } from '../services/data-export'

/** Labels of the administration's audit entries for the subject access (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(adminExportSource))
