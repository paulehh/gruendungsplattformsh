import type { Role } from './policy'

/** What the client knows about the signed-in user (GET /api/me). */
export interface SessionData {
  user: { id: string; name: string; email: string }
  organization: { id: string; slug: string; name: string }
  role: Role
  teams: Array<{ id: string; name: string }>
  enabledModules: string[]
  branding: {
    primaryColor: string | null
    hasLogo: boolean
    /** Changes whenever branding is saved – cache buster for theme and logo. */
    version: string
  }
}
