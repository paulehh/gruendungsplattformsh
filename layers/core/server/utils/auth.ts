import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { account, session, user, verification } from '../db/schema'
import { useEnv } from '../env'

export const MIN_PASSWORD_LENGTH = 10

function createAuth() {
  const env = useEnv()
  return betterAuth({
    appName: 'Gründungsplattform',
    baseURL: env.APP_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.APP_URL],
    database: drizzleAdapter(useDb(), {
      provider: 'pg',
      schema: { user, session, account, verification },
    }),
    emailAndPassword: {
      enabled: true,
      // Accounts are only created through invitations (see services/users.ts).
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      sendResetPassword: async ({ user: recipient, url }) => {
        await sendMail({
          to: recipient.email,
          subject: 'Passwort zurücksetzen – Gründungsplattform',
          text: `Hallo ${recipient.name},\n\nüber diesen Link können Sie ein neues Passwort vergeben:\n${url}\n\nWenn Sie das nicht angefordert haben, können Sie diese E-Mail ignorieren.`,
        })
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: env.AUTH_RATE_LIMIT_MAX },
        '/request-password-reset': { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: 'gp',
      database: { generateId: 'uuid' },
    },
    telemetry: { enabled: false },
  })
}

let instance: ReturnType<typeof createAuth> | undefined

export function useAuth() {
  instance ??= createAuth()
  return instance
}
