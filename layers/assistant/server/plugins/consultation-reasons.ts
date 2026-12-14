import { registerConsultationReasons } from '#layers/crm/server/services/consultation-reasons'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'

/** Names of the reasons the assistant gives its consultation requests (exports). */
export default defineNitroPlugin(() =>
  registerConsultationReasons({
    de: de.crm.consultations.reasons,
    en: en.crm.consultations.reasons,
  }),
)
