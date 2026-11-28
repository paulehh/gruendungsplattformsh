import { registerDigestSource } from '#layers/crm/server/services/digest'
import { readinessDigestSource } from '../services/digest'

/** Assessments and rounds in the weekly digest of the advisory team (H8). */
export default defineNitroPlugin(() => registerDigestSource(readinessDigestSource))
