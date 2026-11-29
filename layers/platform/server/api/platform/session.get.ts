import type { PlatformSessionDto } from '../../../shared/schemas'

/** The signed-in operator – also without two-factor sign-in, to set it up. */
export default definePlatformHandler({ twoFactor: false }, ({ actor }): PlatformSessionDto => ({
  name: actor.name,
  email: actor.email,
  twoFactorEnabled: actor.twoFactorEnabled,
  hasPassword: actor.hasPassword,
}))
