import { fill } from '../../../core/shared/text'
import messages from '../../i18n/locales/de.json'
import type { DigestDto } from '../../shared/digest'
import { digestCounts } from '../../shared/digest'

const texts = messages.crm.mail.digest

/**
 * Plain-text e-mail of the weekly digest. Deliberately only numbers and a
 * link: team names, requests and notes stay in the platform – e-mails end
 * up in mailboxes outside of it.
 */
export function buildDigestMail(input: {
  to: string
  recipientName: string
  organizationName: string
  digest: Pick<DigestDto, 'progress' | 'standstill' | 'requests' | 'upcoming'>
  link: string
}): { to: string; subject: string; text: string } {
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
