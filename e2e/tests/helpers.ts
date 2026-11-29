import { createHmac } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

export const PASSWORD = 'gruenden-2026'

/** Waits until Vue has hydrated the page – clicks before that would be lost. */
export async function hydrated(page: Page) {
  await page.waitForSelector('html[data-hydrated]')
}

export async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await hydrated(page)
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort').fill(PASSWORD)
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
  await hydrated(page)
}

export async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click()
  await page.waitForURL('**/login')
}

/** Accessibility check against WCAG 2.2 AA with axe-core. */
export async function expectNoAxeViolations(page: Page, context: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const summary = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help} → ${violation.nodes
        .map((node) => node.target.join(' '))
        .slice(0, 3)
        .join(' | ')}`,
  )
  expect(summary, `axe violations on ${context}`).toEqual([])
}

/** Mailpit (docker compose) catches every e-mail of the e2e server. */
const MAILPIT = `http://localhost:${process.env.MAILPIT_UI_PORT ?? 8125}`

interface MailpitSummary {
  ID: string
  Subject: string
  To: Array<{ Address: string }>
}

/** Text of the newest e-mail to `address` with this subject – waits up to 10 s for it. */
export async function latestMailTo(
  address: string,
  subject: string,
  after: Date = new Date(0),
): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const response = await fetch(`${MAILPIT}/api/v1/messages?limit=50`)
    const list = (await response.json()) as {
      messages: Array<MailpitSummary & { Created: string }>
    }
    const found = list.messages.find(
      (message) =>
        message.Subject === subject &&
        new Date(message.Created) >= after &&
        message.To.some((to) => to.Address === address),
    )
    if (found) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${found.ID}`)).json()) as {
        Text: string
      }
      return full.Text
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`no e-mail "${subject}" to ${address}`)
}

/** First link in an e-mail text. */
export function linkIn(text: string): string {
  const link = /https?:\/\/\S+/.exec(text)?.[0]
  if (!link) throw new Error('no link in the e-mail')
  return link
}

/** Current code of an authenticator app for a Base32 key (RFC 6238, SHA-1, 6 digits, 30 s). */
export function totp(base32Key: string, now: number = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const char of base32Key.replace(/[\s=]/g, '').toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, '0')
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)))
  const hash = createHmac('sha1', key).update(counter).digest()
  const offset = hash[hash.length - 1]! & 15
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
