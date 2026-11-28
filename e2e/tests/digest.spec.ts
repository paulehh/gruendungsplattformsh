import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Weekly digest of the advisory team (H8): the page behind the Monday e-mail
 * and the opt-out of the e-mail. Founders have no access.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'team@nordstadt.example'

test('advisors see the weekly digest and can opt out of the e-mail', async ({ page }) => {
  await signIn(page, ADVISOR)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Wochenüberblick' })
    .click()
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Wochenüberblick' })).toBeVisible()
  for (const name of [
    'Fortschritt',
    'Ohne Aktivität seit drei Wochen',
    'Offene Gesprächsanfragen',
    'Termine und Fristen der nächsten 14 Tage',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
  }
  // The seed has notes of this week for SolarSense.
  const progress = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Fortschritt' }),
  })
  const solar = progress
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: 'SolarSense' }) })
  await expect(solar.getByText(/Beratungsnotiz/)).toBeVisible()
  await expectNoAxeViolations(page, 'weekly digest')

  const mail = page.getByLabel('Wochenüberblick jeden Montag per E-Mail erhalten')
  await expect(mail).toBeChecked()
  await mail.uncheck()
  await expect(
    page.getByText('Sie erhalten den Wochenüberblick nicht mehr per E-Mail.'),
  ).toBeVisible()
  await page.reload()
  await hydrated(page)
  await expect(mail).not.toBeChecked()
  await mail.check()
  await expect(
    page.getByText('Sie erhalten den Wochenüberblick ab jetzt montags per E-Mail.'),
  ).toBeVisible()
})

test('founders have no weekly digest', async ({ page }) => {
  await signIn(page, FOUNDER)
  await expect(
    page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Wochenüberblick' }),
  ).toHaveCount(0)
  await page.goto('/wochenueberblick')
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Wochenüberblick' })).toHaveCount(0)
})
