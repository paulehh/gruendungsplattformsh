import type { SessionData } from '#layers/core/shared/session'

/** Signed-in user, organization, role and enabled modules. */
export function useSession() {
  const session = useState<SessionData | null>('gp:session', () => null)
  const requestFetch = useRequestFetch()

  async function refresh() {
    session.value = (await requestFetch<SessionData | null>('/api/me')) ?? null
    return session.value
  }

  /**
   * After a successful sign-in: the session of the organization, or
   * `'platform'` for platform operators without any membership (I8).
   */
  async function afterSignIn(): Promise<SessionData | null | 'platform'> {
    try {
      return await refresh()
    } catch (error) {
      const data = (error as { data?: { data?: { code?: string; platform?: boolean } } }).data
      if (data?.data?.code === 'no_membership' && data.data.platform) return 'platform'
      throw error
    }
  }

  /**
   * Signs in with e-mail and password. `'two_factor'`: the password was right,
   * but the account asks for a code from the authenticator app first (I5) –
   * continue on /anmeldung/zweiter-faktor. `'platform'`: continue on
   * /plattform (I8). `null`: no active membership.
   */
  async function signIn(
    email: string,
    password: string,
  ): Promise<SessionData | null | 'two_factor' | 'platform'> {
    const result = await $fetch<{ twoFactorRedirect?: boolean }>('/api/auth/sign-in/email', {
      method: 'POST',
      body: { email, password },
    })
    if (result?.twoFactorRedirect) return 'two_factor'
    return afterSignIn()
  }

  /** Second step of the sign-in: a code from the app or one of the backup codes. */
  async function verifySecondFactor(
    code: string,
    options: { backupCode: boolean; trustDevice: boolean },
  ) {
    const path = options.backupCode ? 'verify-backup-code' : 'verify-totp'
    await $fetch(`/api/auth/two-factor/${path}`, {
      method: 'POST',
      body: { code, trustDevice: options.trustDevice },
    })
    return afterSignIn()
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

  return { session, refresh, signIn, verifySecondFactor, signOut, switchOrganization }
}
