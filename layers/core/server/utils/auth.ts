import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { twoFactor } from 'better-auth/plugins/two-factor'
import { account, session, twoFactor as twoFactorTable, user, verification } from '../db/schema'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../shared/schemas'
import { useEnv } from '../env'
import { localeOfUser } from '../services/account'
import { buildPasswordResetMail, PASSWORD_RESET_VALID_SECONDS } from '../services/auth-mail'

function createAuth() {
  const env = useEnv()
  return betterAuth({
    appName: 'Gründungsplattform',
    baseURL: env.APP_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.APP_URL],
    // Name changes go through /api/account (validated, no image URL); e-mail
    // addresses are managed by the organization; deleting a person happens
    // through the admin (I9) so that the history is anonymized properly.
    disabledPaths: [
      '/update-user',
      '/change-email',
      '/delete-user',
      '/delete-user/callback',
      '/sign-up/email',
    ],
    database: drizzleAdapter(useDb(), {
      provider: 'pg',
      schema: { user, session, account, verification, twoFactor: twoFactorTable },
    }),
    plugins: [
      // TOTP with an authenticator app plus ten backup codes (I5). Secret and
      // codes are stored encrypted; after five wrong codes the sign-in locks.
      twoFactor({
        issuer: 'Gründungsplattform',
        // The app key is always encrypted; the backup codes only on request.
        backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: 'encrypted' },
      }),
    ],
    emailAndPassword: {
      enabled: true,
      // Accounts are only created through invitations (see services/users.ts).
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      resetPasswordTokenExpiresIn: PASSWORD_RESET_VALID_SECONDS,
      // Whoever reset the password may have done so because the old one leaked.
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user: recipient, url }) => {
        // Not awaited: the answer must not take longer for existing addresses
        // than for unknown ones (no account enumeration via timing).
        localeOfUser(useDb(), recipient.id)
          .then((locale) =>
            sendMail(
              buildPasswordResetMail({
                to: recipient.email,
                name: recipient.name,
                link: url,
                locale,
              }),
            ),
          )
          .then(() => logger.info('auth.password_reset_requested', { userId: recipient.id }))
          .catch((error: unknown) =>
            logger.error('auth.password_reset_mail_failed', {
              userId: recipient.id,
              error: error instanceof Error ? error.name : 'unknown',
            }),
          )
      },
      onPasswordReset: async ({ user: changed }) => {
        logger.info('auth.password_reset', { userId: changed.id })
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
        // Codes of the second factor (I5); wrong codes also lock the sign-in.
        '/two-factor/*': { window: 60, max: env.AUTH_RATE_LIMIT_MAX },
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
