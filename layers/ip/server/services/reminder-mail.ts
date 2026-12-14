import type { Locale } from '../../../core/shared/locale'
import { LOCALE_TAGS, localized } from '../../../core/shared/locale'
import { fill } from '../../../core/shared/text'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { IpRightKind } from '../../shared/rights'

/**
 * Plain-text reminder e-mail in the language of the recipient (M7). The
 * wording lives in the layer's language files (`ip.mail.reminder`), like
 * every other text of the module; placeholders use the vue-i18n syntax `{name}`.
 *
 * Deliberately left out: the title of the right and every note. Until an
 * application is published its subject is secret, and e-mails end up in
 * mailboxes outside the platform.
 */
const messages = localized({ de, en })

export interface ReminderMailEntry {
  title: string
  dueDate: string
  kind: IpRightKind
  daysLeft: number
}

export { fill }

export function buildReminderMail(input: {
  to: string
  recipientName: string
  teamName: string
  entries: ReminderMailEntry[]
  link: string
  locale: Locale
}): { to: string; subject: string; text: string } {
  const texts = messages(input.locale).ip.mail.reminder
  const kinds = messages(input.locale).ip.kinds
  const dayFormat = new Intl.DateTimeFormat(LOCALE_TAGS[input.locale], {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })
  const when = (daysLeft: number) =>
    daysLeft <= 0
      ? texts.today
      : daysLeft === 1
        ? texts.tomorrow
        : fill(texts.inDays, { n: daysLeft })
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
