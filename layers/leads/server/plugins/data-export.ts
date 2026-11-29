import { registerExportSource } from '#layers/transfer/server/services/sources'
import { leadsExportSource } from '../services/data-export'

/** The teams' contacts in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(leadsExportSource))
