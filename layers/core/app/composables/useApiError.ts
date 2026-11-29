interface ApiErrorShape {
  statusCode?: number
  data?: {
    /** Better Auth answers `{ code: 'INVALID_PASSWORD', message }`. */
    code?: unknown
    data?: { code?: string; issues?: Array<{ path: string; message: string }> }
  }
}

/** Stable error code of a failed API call (`errors.<code>` in i18n). */
export function apiErrorCode(error: unknown): string {
  const shape = error as ApiErrorShape | null
  const own = shape?.data?.data?.code
  if (own) return own
  if (shape?.statusCode === 429) return 'rate_limited'
  // Better Auth (/api/auth/*): UPPER_SNAKE codes become `auth_<lower_snake>`.
  const auth = shape?.data?.code
  if (typeof auth === 'string' && /^[A-Z][A-Z0-9_]*$/.test(auth))
    return `auth_${auth.toLowerCase()}`
  return shape?.statusCode === 401 ? 'unauthenticated' : 'unknown'
}

/** Translates API errors into a German message for the user. */
export function useApiError() {
  const { t, te } = useI18n()
  return (error: unknown): string => {
    const code = apiErrorCode(error)
    return te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.unknown')
  }
}
