import { registerExportSource } from '#layers/transfer/server/services/sources'
import { knowledgeExportSource } from '../services/data-export'

/** Knowledge base data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(knowledgeExportSource))
