import { registerExportSource } from '#layers/transfer/server/services/sources'
import { assistantExportSource } from '../services/data-export'

/** Assistant data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(assistantExportSource))
