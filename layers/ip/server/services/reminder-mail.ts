import messages from '../../i18n/locales/de.json'
import type { IpRightKind } from '../../shared/rights'

/**
 * Plain-text reminder e-mail. The wording lives in the layer's de.json
 * (`ip.mail.reminder`), like every other text of the module; placeholders use
 * the vue-i18n syntax `{name}`.
 *
 * Deliberately left out: the title of the right and every note. Until an
 * application is published its subject is secret, and e-mails end up in
 * mailboxes outside the platform.
 */
const texts = messages.ip.mail.reminder
const kinds = messages.ip.kinds

export interface ReminderMailEntry {
  title: string
  dueDate: string
  kind: IpRightKind
  daysLeft: number
}

const dayFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' })

export function fill(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  )
}

function when(daysLeft: number): string {
  if (daysLeft <= 0) return texts.today
  if (daysLeft === 1) return texts.tomorrow
  return fill(texts.inDays, { n: daysLeft })
}

export function buildReminderMail(input: {
  to: string
  recipientName: string
  teamName: string
  entries: ReminderMailEntry[]
  link: string
}): { to: string; subject: string; text: string } {
  const lines = [
    fill(texts.greeting, { name: input.recipientName }),
    '',
    fill(texts.intro, { team: input.teamName }),
    '',
    ...input.entries.map((entry) =>
      fill(texts.line, {
        date: dayFormat.format(new Date(`${entry.dueDate}T00:00:00Z`)),
        title: entry.title,
        kind: kinds[entry.kind],
        when: when(entry.daysLeft),
      }),
    ),
    '',
    texts.details,
    input.link,
    '',
    texts.footer,
  ]
  return {
    to: input.to,
    subject: fill(texts.subject, { team: input.teamName }),
    text: lines.join('\n'),
  }
}
