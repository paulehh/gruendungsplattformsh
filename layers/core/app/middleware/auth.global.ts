import type { AppAction } from '#gp/modules'

/** Only same-site paths are accepted as redirect targets (no open redirect). */
export function safeRedirect(target: unknown): string {
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//')
    ? target
    : '/'
}

/**
 * Route guard. Pages are private unless they declare `public: true`;
 * `module` and `access` in the page meta are checked against the session.
 * This is a convenience for the UI – the API enforces the same rules.
 */
export default defineNuxtRouteMiddleware((to) => {
  const { session } = useSession()
  if (to.meta.platform) return

  if (!session.value) {
    if (to.meta.public) return
    return navigateTo({
      path: '/login',
      query: to.fullPath === '/' ? undefined : { redirect: to.fullPath },
    })
  }
  if (to.path === '/login') return navigateTo(safeRedirect(to.query.redirect))

  const { canAccess, isModuleEnabled } = usePermissions()
  if (to.meta.module && !isModuleEnabled(to.meta.module)) {
    return abortNavigation(createError({ statusCode: 404, statusMessage: 'module_disabled' }))
  }
  if (to.meta.access && !canAccess(to.meta.access as AppAction)) {
    return abortNavigation(createError({ statusCode: 403, statusMessage: 'forbidden' }))
  }
})
