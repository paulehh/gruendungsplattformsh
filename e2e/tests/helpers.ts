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
  await page.getByRole('button', { name: 'Abmelden' }).click()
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
