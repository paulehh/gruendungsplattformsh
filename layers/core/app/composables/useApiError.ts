import { apiErrorCode } from '../../shared/api-error'

export { apiErrorCode }

/** Translates API errors into a German message for the user. */
export function useApiError() {
  const { t, te } = useI18n()
  return (error: unknown): string => {
    const code = apiErrorCode(error)
    return te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.unknown')
  }
}
