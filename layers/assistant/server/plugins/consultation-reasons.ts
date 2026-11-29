import { registerConsultationReasons } from '#layers/crm/server/services/consultation-reasons'
import messages from '../../i18n/locales/de.json'

/** Names of the reasons the assistant gives its consultation requests (exports). */
export default defineNitroPlugin(() =>
  registerConsultationReasons(messages.crm.consultations.reasons),
)
