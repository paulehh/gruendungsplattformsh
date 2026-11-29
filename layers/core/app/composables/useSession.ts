import type { SessionData } from '#layers/core/shared/session'

/** Signed-in user, organization, role and enabled modules. */
export function useSession() {
  const session = useState<SessionData | null>('gp:session', () => null)
  const requestFetch = useRequestFetch()

  async function refresh() {
    session.value = (await requestFetch<SessionData | null>('/api/me')) ?? null
    return session.value
  }

  async function signIn(email: string, password: string) {
    await $fetch('/api/auth/sign-in/email', { method: 'POST', body: { email, password } })
    return refresh()
  }

  async function signOut() {
    await $fetch('/api/auth/sign-out', { method: 'POST', body: {} })
    session.value = null
    await navigateTo('/login')
  }

  /**
   * Switches to another organization of the person (I7). Reloads the whole
   * app: data, permissions and branding all belong to the organization.
   */
  async function switchOrganization(organizationId: string) {
    await $fetch('/api/account/organization', { method: 'PUT', body: { organizationId } })
    await reloadNuxtApp({ path: '/', force: true })
  }

  return { session, refresh, signIn, signOut, switchOrganization }
}
