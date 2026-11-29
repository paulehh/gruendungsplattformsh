import { registerExportSource } from '#layers/transfer/server/services/sources'
import { newsExportSource } from '../services/data-export'

/** News data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(newsExportSource))
