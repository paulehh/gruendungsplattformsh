import { describe, expect, it } from 'vitest'
import assistantMessages from '../../../assistant/i18n/locales/de.json'
import {
  consultationReasonLabel,
  registerConsultationReasons,
} from '../../server/services/consultation-reasons'

describe('consultation reasons outside the browser', () => {
  it('names the CRM topics and falls back to the code', () => {
    expect(consultationReasonLabel('funding')).toBe('Finanzierung und Förderung')
    expect(consultationReasonLabel('unknown_reason')).toBe('unknown_reason')
  })

  it('names the reasons another layer registers', () => {
    expect(consultationReasonLabel('explicit_request')).toBe('explicit_request')
    registerConsultationReasons(assistantMessages.crm.consultations.reasons)
    expect(consultationReasonLabel('explicit_request')).toBe(
      'Gesprächswunsch (über den Assistenten)',
    )
  })
})
