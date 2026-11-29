import { registerOrganizationSetup, setupCoreDefaults } from '../services/organization-setup'

/** Branding and team phases for every new organization (I8). */
export default defineNitroPlugin(() => {
  registerOrganizationSetup('core.defaults', setupCoreDefaults)
})
