import { describe, expect, it } from 'vitest'
import assistantDe from '../../../assistant/i18n/locales/de.json'
import assistantEn from '../../../assistant/i18n/locales/en.json'
import {
  consultationReasonLabel,
  registerConsultationReasons,
} from '../../server/services/consultation-reasons'

describe('consultation reasons outside the browser', () => {
  it('names the CRM topics and falls back to the code', () => {
    expect(consultationReasonLabel('funding')).toBe('Finanzierung und Förderung')
    expect(consultationReasonLabel('funding', 'en')).not.toBe('Finanzierung und Förderung')
    expect(consultationReasonLabel('unknown_reason')).toBe('unknown_reason')
  })

  it('names the reasons another layer registers, per language (M7)', () => {
    expect(consultationReasonLabel('explicit_request')).toBe('explicit_request')
    registerConsultationReasons({
      de: assistantDe.crm.consultations.reasons,
      en: assistantEn.crm.consultations.reasons,
    })
    expect(consultationReasonLabel('explicit_request')).toBe(
      'Gesprächswunsch (über den Assistenten)',
    )
    expect(consultationReasonLabel('explicit_request', 'en')).toBe(
      assistantEn.crm.consultations.reasons.explicit_request,
    )
  })
})
