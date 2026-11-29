import { registerExportSource } from '#layers/transfer/server/services/sources'
import { platformExportSource } from '../services/data-export'

/** Labels of the platform actions in the subject access (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(platformExportSource))
