import { registerExportSource } from '#layers/transfer/server/services/sources'
import { financeExportSource } from '../services/data-export'

/** Finance data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(financeExportSource))
