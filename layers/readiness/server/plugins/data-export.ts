import { registerExportSource } from '#layers/transfer/server/services/sources'
import { readinessExportSource } from '../services/data-export'

/** Readiness data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(readinessExportSource))
