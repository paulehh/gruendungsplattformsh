import { registerExportSource } from '#layers/transfer/server/services/sources'
import { canvasExportSource } from '../services/data-export'

/** Canvas data in the subject access and the team package (ADR 0021). */
export default defineNitroPlugin(() => registerExportSource(canvasExportSource))
