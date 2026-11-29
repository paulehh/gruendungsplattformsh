import type { AppAction } from '#gp/modules'

declare module '#app' {
  interface PageMeta {
    /** Accessible without signing in (login, invitation, legal pages). */
    public?: boolean
    /**
     * Platform area (I8): needs no organization – the page asks its own API,
     * which checks the sign-in and the operator role.
     */
    platform?: boolean
    /** Module the page belongs to; 404 when the module is switched off. */
    module?: string
    /** Capability required to open the page; 403 otherwise. */
    access?: AppAction
  }
}

export {}
