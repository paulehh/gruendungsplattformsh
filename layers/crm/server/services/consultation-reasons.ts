import type { Locale } from '../../../core/shared/locale'
import { DEFAULT_LOCALE, LOCALES } from '../../../core/shared/locale'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'

/**
 * Names of the reasons of consultation requests outside the browser (exports).
 * The CRM names its own topics; a layer that creates requests with further
 * reason codes – the assistant – registers their names here, just as it adds
 * them to `crm.consultations.reasons` in its language files (ADR 0013).
 * One name per language (M7).
 */
const labels: Record<Locale, Map<string, string>> = {
  de: new Map(Object.entries(de.crm.consultations.reasons)),
  en: new Map(Object.entries(en.crm.consultations.reasons)),
}

export function registerConsultationReasons(
  extra: Partial<Record<Locale, Record<string, string>>>,
): void {
  for (const locale of LOCALES) {
    for (const [code, label] of Object.entries(extra[locale] ?? {})) {
      labels[locale].set(code, label)
    }
  }
}

/** The name of a reason in a language (German if missing), or the code if nobody registered one. */
export function consultationReasonLabel(code: string, locale: Locale = DEFAULT_LOCALE): string {
  return labels[locale]?.get(code) ?? labels.de.get(code) ?? code
}
