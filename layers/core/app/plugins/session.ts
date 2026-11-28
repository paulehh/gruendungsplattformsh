/** Loads the session once (during SSR) so middleware and layout can rely on it. */
export default defineNuxtPlugin({
  name: 'gp:session',
  enforce: 'pre',
  async setup(nuxtApp) {
    const { refresh } = useSession()
    if (import.meta.server || !nuxtApp.payload.serverRendered) {
      try {
        await refresh()
      } catch {
        // A broken session (e.g. deactivated membership) is treated as signed out.
      }
    }
  },
})
