/**
 * Escalation detection: when does the assistant reach its limits and has to
 * hand over to the human advisory team? Rule-based and deterministic on
 * purpose – this decision must be explainable and testable, and it must work
 * with every model, including the mock.
 */

export const ESCALATION_REASONS = [
  'explicit_request',
  'legal_tax',
  'ip_strategy',
  'funding_decision',
  'distress',
  'dissatisfaction',
  'no_sources',
] as const
export type EscalationReason = (typeof ESCALATION_REASONS)[number]

export interface EscalationInput {
  /** The current message of the user. */
  message: string
  /** Earlier user messages of the conversation, oldest first. */
  previousUserMessages: readonly string[]
  /** How many knowledge base sources the retrieval found for the current message. */
  sourcesFound: number
  /** How many earlier answers in this conversation had no sources. */
  previousAnswersWithoutSources: number
}

export interface Escalation {
  reason: EscalationReason
}

const PATTERNS: Array<{ reason: EscalationReason; patterns: RegExp[] }> = [
  {
    reason: 'explicit_request',
    patterns: [
      /\b(mit|zu)\s+(einem|einer|meinem|meiner|der|dem)?\s*(berater|beraterin|berater:in|menschen|ansprechpartner\w*)\b.*\b(sprechen|reden|termin|gespräch)/i,
      /\bpersönliche[sn]?\s+(gespräch|beratung|termin)/i,
      /\b(rückruf|beratungstermin|gesprächstermin)\b/i,
    ],
  },
  {
    reason: 'distress',
    patterns: [
      /\b(aufgeben|hinschmeißen|alles hinwerfen)\b/i,
      /\b(überfordert|verzweifelt|ausgebrannt|burn-?out)\b/i,
      /\b(weiß|wissen)\s+nicht\s+mehr\s+weiter\b/i,
      /\b(streit|zerwürfnis|konflikt)\s+(im|mit\s+(dem|meinem|unserem))\s*(team|mitgründer\w*|gründungsteam)/i,
    ],
  },
  {
    reason: 'legal_tax',
    patterns: [
      /\b(steuer\w*|finanzamt|umsatzsteuer|gewerbesteuer)\b/i,
      /\b(haftung|haften|hafte ich|abmahnung|klage|verklagt|anwalt|anwältin|rechtsstreit)\b/i,
      /\b(vertrag|arbeitsvertrag|gesellschaftsvertrag|agb)\b.*\b(prüfen|rechtssicher|aufsetzen|unterschreiben)\b/i,
      /\bwelche\s+rechtsform\b/i,
      /\b(insolvenz|scheinselbst\w*)\b/i,
    ],
  },
  {
    reason: 'ip_strategy',
    patterns: [
      /\b(patent|gebrauchsmuster|marke|design)\b.*\b(anmelden|anmeldung|strategie|verletz\w*|einspruch)\b/i,
      /\b(soll\w*|müssen|lohnt)\b.*\b(patent\w*|schutzrecht\w*)\b/i,
      /\b(lizenzvertrag|freedom[- ]to[- ]operate|erfindervergütung)\b/i,
      /\b(vor|ohne)\s+(der\s+)?anmeldung\s+veröffentlich\w*/i,
    ],
  },
  {
    reason: 'funding_decision',
    patterns: [
      /\b(term\s?sheet|wandeldarlehen|beteiligungsvertrag|cap\s?table)\b/i,
      /\b(anteile|prozent)\b.*\b(abgeben|verkaufen|investor\w*)\b/i,
      /\b(angebot|bewertung)\b.*\binvestor\w*/i,
      /\b(kredit|darlehen)\s+aufnehmen\b/i,
      /\binvestor\w*\b.*\b(annehmen|ablehnen|zusagen|unterschreiben)\b/i,
    ],
  },
]

const DISSATISFACTION = [
  /\b(hilft|bringt)\s+(mir|uns)?\s*(gar\s+)?nicht/i,
  /\bdas\s+(stimmt|passt)\s+nicht\b/i,
  /\b(falsch|unsinn|nutzlos|quatsch)\b/i,
  /\bversteh\w*\s+(mich|uns|das|die frage)\s+nicht\b/i,
  /\bschon\s+(mal\s+)?gefragt\b/i,
]

const isDissatisfied = (text: string) => DISSATISFACTION.some((pattern) => pattern.test(text))

/** A message long enough to be a real question (not "danke" or "ok"). */
const MIN_QUESTION_LENGTH = 20

export function detectEscalation(input: EscalationInput): Escalation | null {
  const message = input.message.trim()

  for (const group of PATTERNS) {
    if (group.patterns.some((pattern) => pattern.test(message))) return { reason: group.reason }
  }

  // Repeated dissatisfaction: this message and at least one earlier one.
  if (isDissatisfied(message) && input.previousUserMessages.some(isDissatisfied)) {
    return { reason: 'dissatisfaction' }
  }

  // No sources twice in a row means the knowledge base cannot carry this
  // conversation. Once is answered honestly ("nothing found"), twice hands over.
  if (
    message.length >= MIN_QUESTION_LENGTH &&
    input.sourcesFound === 0 &&
    input.previousAnswersWithoutSources >= 1
  ) {
    return { reason: 'no_sources' }
  }

  return null
}
