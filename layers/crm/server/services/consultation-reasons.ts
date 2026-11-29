import messages from '../../i18n/locales/de.json'

/**
 * Names of the reasons of consultation requests outside the browser (exports).
 * The CRM names its own topics; a layer that creates requests with further
 * reason codes – the assistant – registers their names here, just as it adds
 * them to `crm.consultations.reasons` in its de.json (ADR 0013).
 */
const labels = new Map<string, string>(Object.entries(messages.crm.consultations.reasons))

export function registerConsultationReasons(extra: Record<string, string>): void {
  for (const [code, label] of Object.entries(extra)) labels.set(code, label)
}

/** The name of a reason, or the code if nobody registered one. */
export function consultationReasonLabel(code: string): string {
  return labels.get(code) ?? code
}
