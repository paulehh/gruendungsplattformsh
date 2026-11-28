interface ApiErrorShape {
  statusCode?: number
  data?: { data?: { code?: string; issues?: Array<{ path: string; message: string }> } }
}

/** Stable error code of a failed API call (`errors.<code>` in i18n). */
export function apiErrorCode(error: unknown): string {
  const shape = error as ApiErrorShape | null
  return shape?.data?.data?.code ?? (shape?.statusCode === 401 ? 'unauthenticated' : 'unknown')
}

/** Translates API errors into a German message for the user. */
export function useApiError() {
  const { t, te } = useI18n()
  return (error: unknown): string => {
    const code = apiErrorCode(error)
    return te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.unknown')
  }
}
