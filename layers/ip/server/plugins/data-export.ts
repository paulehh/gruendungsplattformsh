import { registerExportSource } from '#layers/transfer/server/services/sources'
import { ipExportSource } from '../services/data-export'

/** Industrial property rights in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(ipExportSource))
