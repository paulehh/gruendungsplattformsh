import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/** Backup overview (K3): admins see the state of the nightly backup, nobody else. */
test('admins see the state and the latest runs of the backup', async ({ page }) => {
  await signIn(page, 'admin@nordstadt.example')
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Sicherungen' })
    .click()
  await expect(page).toHaveURL(/\/admin\/backup$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Sicherungen' })).toBeVisible()
  await expect(page.getByText('Die Sicherung ist aktuell')).toBeVisible()
  const runs = page.getByRole('table', { name: 'Die letzten Sicherungen, neueste zuerst' })
  await expect(runs.getByRole('row')).toHaveCount(3)
  await expect(runs.getByText('Erfolgreich').first()).toBeVisible()
  await expectNoAxeViolations(page, 'backup overview')
})

test('the advisory team does not see the backups', async ({ page }) => {
  await signIn(page, 'beratung@nordstadt.example')
  await expect(
    page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', {
      name: 'Sicherungen',
    }),
  ).toHaveCount(0)
  expect((await page.request.get('/api/backup/runs')).status()).toBe(403)
})
