import { registerOrganizationSetup } from '#layers/core/server/services/organization-setup'
import { createDefaultModel } from '../services/model'

/** Every new organization starts with its own copy of the default model (I8). */
export default defineNitroPlugin(() => {
  registerOrganizationSetup('readiness.model', async (db, organizationId) => {
    await createDefaultModel(db, organizationId)
  })
})
