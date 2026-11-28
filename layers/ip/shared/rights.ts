/**
 * Domain logic of industrial property rights: kinds, statuses, deadline
 * states, reminder stages and typical deadlines. Pure functions, shared by
 * client and server.
 */
import { addMonthsToDay, daysBetween } from '../../core/shared/time'

export const IP_RIGHT_KINDS = ['patent', 'utility_model', 'trademark', 'design'] as const
export type IpRightKind = (typeof IP_RIGHT_KINDS)[number]

export const IP_RIGHT_STATUSES = [
  'idea',
  'in_preparation',
  'filed',
  'published',
  'granted',
  'rejected',
  'withdrawn',
  'lapsed',
] as const
export type IpRightStatus = (typeof IP_RIGHT_STATUSES)[number]

/** Statuses in which a right protects (or may still protect) the venture. */
export const ACTIVE_STATUSES: readonly IpRightStatus[] = ['filed', 'published', 'granted']
/** Statuses that end the life of a right; their open deadlines no longer matter. */
export const CLOSED_STATUSES: readonly IpRightStatus[] = ['rejected', 'withdrawn', 'lapsed']

// --- deadlines --------------------------------------------------------------

/** Days before the due date at which reminders can be sent (0 = on the day). */
export const REMINDER_DAY_OPTIONS = [60, 30, 14, 7, 1, 0] as const
export type ReminderDay = (typeof REMINDER_DAY_OPTIONS)[number]
export const DEFAULT_REMINDER_DAYS: readonly ReminderDay[] = [30, 7]

/** A deadline counts as "due soon" this many days ahead. */
export const DUE_SOON_DAYS = 30

export type DeadlineState = 'done' | 'overdue' | 'due_soon' | 'upcoming'

export function deadlineState(
  deadline: { dueDate: string; done: boolean },
  today: string,
): DeadlineState {
  if (deadline.done) return 'done'
  const left = daysBetween(today, deadline.dueDate)
  if (left < 0) return 'overdue'
  if (left <= DUE_SOON_DAYS) return 'due_soon'
  return 'upcoming'
}

/**
 * The reminder stage to send today, or `null`. Only the most urgent stage
 * that has been reached is sent – a deadline entered five days ahead gets one
 * mail, not three. A stage is skipped when an equally or more urgent one went
 * out already (stored in `sentDays`). Past and finished deadlines get none.
 */
export function dueReminderStage(input: {
  dueDate: string
  today: string
  reminderDays: readonly number[]
  sentDays: readonly number[]
  done: boolean
}): number | null {
  if (input.done) return null
  const left = daysBetween(input.today, input.dueDate)
  if (left < 0) return null
  const reached = input.reminderDays.filter((days) => days >= left)
  if (reached.length === 0) return null
  const stage = Math.min(...reached)
  if (input.sentDays.some((days) => days <= stage)) return null
  return stage
}

/** Sorted, unique reminder days from the allowed options. */
export function normalizeReminderDays(days: readonly number[]): ReminderDay[] {
  return REMINDER_DAY_OPTIONS.filter((option) => days.includes(option))
}

// --- typical deadlines ----------------------------------------------------

export type DeadlineSuggestionCode =
  'priority_period' | 'pct_national_phase' | 'examination_request' | 'renewal'

export interface DeadlineSuggestion {
  code: DeadlineSuggestionCode
  dueDate: string
  /** Date the deadline is computed from. */
  basis: 'filing' | 'priority'
}

/** Paris Convention: 12 months for technical rights, 6 months for signs and designs. */
const PRIORITY_MONTHS: Record<IpRightKind, number> = {
  patent: 12,
  utility_model: 12,
  trademark: 6,
  design: 6,
}

/** Renewal of a German trademark (10 years) and design (every 5 years). */
const RENEWAL_MONTHS: Partial<Record<IpRightKind, number>> = { trademark: 120, design: 60 }

/**
 * Typical deadlines that follow from the filing and priority dates. Only a
 * starting point: the UI labels them as suggestions to be checked with a
 * patent attorney, and the team decides which to take over. Past dates are
 * left out.
 */
export function suggestDeadlines(
  right: { kind: IpRightKind; filingDate: string | null; priorityDate: string | null },
  today: string,
): DeadlineSuggestion[] {
  const suggestions: DeadlineSuggestion[] = []
  const priority = right.priorityDate ?? right.filingDate
  const priorityBasis = right.priorityDate ? 'priority' : 'filing'
  if (priority) {
    suggestions.push({
      code: 'priority_period',
      dueDate: addMonthsToDay(priority, PRIORITY_MONTHS[right.kind]),
      basis: priorityBasis,
    })
    if (right.kind === 'patent') {
      suggestions.push({
        code: 'pct_national_phase',
        dueDate: addMonthsToDay(priority, 30),
        basis: priorityBasis,
      })
    }
  }
  if (right.filingDate) {
    if (right.kind === 'patent') {
      suggestions.push({
        code: 'examination_request',
        dueDate: addMonthsToDay(right.filingDate, 84),
        basis: 'filing',
      })
    }
    const renewal = RENEWAL_MONTHS[right.kind]
    if (renewal) {
      suggestions.push({
        code: 'renewal',
        dueDate: addMonthsToDay(right.filingDate, renewal),
        basis: 'filing',
      })
    }
  }
  return suggestions
    .filter((suggestion) => daysBetween(today, suggestion.dueDate) >= 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

// --- documents --------------------------------------------------------------

export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024
export const DOCUMENTS_PER_RIGHT = 50

const OFFICE_TYPES: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
}

/** File extensions offered in the upload field. */
export const DOCUMENT_ACCEPT = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  ...Object.keys(OFFICE_TYPES).map((ext) => `.${ext}`),
]

const startsWith = (data: Uint8Array, bytes: readonly number[]) =>
  bytes.every((byte, index) => data[index] === byte)

/**
 * Content type of an uploaded document, decided by its content and – for the
 * ZIP based office formats – its extension. Anything else is refused, so the
 * download can never be served as HTML or script.
 */
export function detectDocumentType(data: Uint8Array, fileName: string): string | null {
  if (startsWith(data, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(data, [0x50, 0x4b, 0x03, 0x04])) {
    const extension = fileName.toLowerCase().split('.').pop() ?? ''
    return OFFICE_TYPES[extension] ?? null
  }
  return null
}

/** File name safe for storage and a Content-Disposition header. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  // Control characters and quotes would break the Content-Disposition header.
  const cleaned = Array.from(base.normalize('NFC'))
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0
      return code > 0x1f && code !== 0x7f && char !== '"'
    })
    .join('')
    .trim()
    .slice(0, 160)
  return cleaned || 'dokument'
}
