import type { Locale } from './locale'
import type { Role } from './policy'

/** An organization the signed-in person can switch to. */
export interface OrganizationChoice {
  id: string
  name: string
  role: Role
}

/** What the client knows about the signed-in user (GET /api/me). */
export interface SessionData {
  user: { id: string; name: string; email: string }
  organization: { id: string; slug: string; name: string; defaultLocale: Locale }
  /** Language of the interface: the person's choice, else the organization's default (M7). */
  locale: Locale
  role: Role
  teams: Array<{ id: string; name: string }>
  /** Every organization with an active membership – more than one offers switching (I7). */
  organizations: OrganizationChoice[]
  enabledModules: string[]
  /** Founders only: own teams per module switched on per team (M15, see `Actor`). */
  moduleTeamIds?: Readonly<Record<string, readonly string[]>>
  /** Operates the platform (I8): the header links to /plattform. */
  platformOperator: boolean
  branding: {
    primaryColor: string | null
    hasLogo: boolean
    /** Changes whenever branding is saved – cache buster for theme and logo. */
    version: string
  }
}
