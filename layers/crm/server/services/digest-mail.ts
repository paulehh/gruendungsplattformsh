import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { fill } from '../../../core/shared/text'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { DigestDto } from '../../shared/digest'
import { digestCounts } from '../../shared/digest'

const messages = localized({ de, en })

/**
 * Plain-text e-mail of the weekly digest, in the language of the recipient
 * (M7). Deliberately only numbers and a link: team names, requests and notes
 * stay in the platform – e-mails end up in mailboxes outside of it.
 */
export function buildDigestMail(input: {
  to: string
  recipientName: string
  organizationName: string
  digest: Pick<DigestDto, 'progress' | 'standstill' | 'requests' | 'upcoming'>
  link: string
  locale: Locale
}): { to: string; subject: string; text: string } {
  const texts = messages(input.locale).crm.mail.digest
  const n = digestCounts(input.digest)
  const lines = [
    fill(texts.greeting, { name: input.recipientName }),
    '',
    fill(texts.intro, { organization: input.organizationName }),
    '',
    `- ${fill(texts.progress, { n: n.progress })}`,
    `- ${fill(texts.standstill, { n: n.standstill })}`,
    `- ${fill(texts.requests, { n: n.requests })}`,
    `- ${fill(texts.upcoming, { n: n.upcoming })}`,
    '',
    texts.details,
    input.link,
    '',
    texts.footer,
  ]
  return { to: input.to, subject: texts.subject, text: lines.join('\n') }
}
