import { registerOrganizationSetup } from '#layers/core/server/services/organization-setup'
import { setupDefaultModel } from '../services/model'

/**
 * Every new organization starts with its own copy of the default model (I8),
 * in the default language of the organization (M16).
 */
export default defineNitroPlugin(() => {
  registerOrganizationSetup('readiness.model', setupDefaultModel)
})
